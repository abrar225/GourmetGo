'use client';
import axios from 'axios';
import React, { useCallback, useEffect, useState } from 'react';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import AdminActionDialog from '../AdminActionDialog';

interface Order {
  id: number;
  status: string;
  total: string;
  created_at: string;
  restaurant?: string;
  restaurant_name?: string;
  customer_name?: string;
  delivery_address_text: string;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [actionOrder, setActionOrder] = useState<Order | null>(null);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [processingAction, setProcessingAction] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const fetchOrders = useCallback(async () => {
    try {
      const response = await api.get('/orders/all/');
      setOrders(extractResults<Order>(response.data));
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to fetch orders'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchOrders]);

  const pendingStatuses = ['placed', 'confirmed', 'preparing', 'ready'];
  const activeStatuses = [...pendingStatuses, 'picked_up'];
  const completedStatuses = ['delivered', 'cancelled'];

  const filteredOrders = orders.filter(o => {
    let matchesFilter = true;
    if (filter === 'pending') matchesFilter = pendingStatuses.includes(o.status);
    if (filter === 'active') matchesFilter = activeStatuses.includes(o.status);
    if (filter === 'completed') matchesFilter = completedStatuses.includes(o.status);

    const searchLower = searchQuery.toLowerCase();
    const matchesSearch = 
      o.id.toString().includes(searchLower) ||
      (o.restaurant_name && o.restaurant_name.toLowerCase().includes(searchLower)) ||
      (o.customer_name && o.customer_name.toLowerCase().includes(searchLower)) ||
      (o.delivery_address_text && o.delivery_address_text.toLowerCase().includes(searchLower));

    return matchesFilter && matchesSearch;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'placed': 
      case 'confirmed': 
        return (
          <span className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-[#e3a008]/20 text-[#e3a008] font-label-caps text-label-caps border border-[#e3a008]/30">
            <span className="w-2 h-2 rounded-full bg-[#e3a008] animate-pulse"></span>
            {status.replace('_', ' ')}
          </span>
        );
      case 'preparing': 
        return (
          <span className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-[#390c00] text-primary-fixed font-label-caps text-label-caps border border-[#832600]">
            <span className="w-2 h-2 rounded-full bg-primary-fixed animate-pulse"></span>
            {status.replace('_', ' ')}
          </span>
        );
      case 'ready': 
      case 'picked_up': 
        return (
          <span className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-[#003834] text-[#70f8e8] font-label-caps text-label-caps border border-[#005049]">
            <span className="material-symbols-outlined text-[14px]">local_shipping</span>
            {status.replace('_', ' ')}
          </span>
        );
      case 'delivered': 
        return (
          <span className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-white/5 text-[#8e8e93] font-label-caps text-label-caps border border-white/10">
            <span className="material-symbols-outlined text-[14px]">check_circle</span>
            {status.replace('_', ' ')}
          </span>
        );
      case 'cancelled': 
        return (
          <span className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-error/20 text-[#ffb4ab] font-label-caps text-label-caps border border-error/30">
            <span className="material-symbols-outlined text-[14px]">cancel</span>
            {status.replace('_', ' ')}
          </span>
        );
      default: 
        return (
          <span className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-white/5 text-[#8e8e93] font-label-caps text-label-caps border border-white/10">
            {status.replace('_', ' ')}
          </span>
        );
    }
  };

  const getFilterCount = (filterType: string) => {
    if (filterType === 'all') return orders.length;
    if (filterType === 'pending') return orders.filter(o => pendingStatuses.includes(o.status)).length;
    if (filterType === 'active') return orders.filter(o => activeStatuses.includes(o.status)).length;
    if (filterType === 'completed') return orders.filter(o => completedStatuses.includes(o.status)).length;
    return 0;
  };

  const handleOrderAction = async (order: Order, action: 'cancel' | 'delete') => {
    setProcessingId(order.id);
    setProcessingAction(action);
    setActionError('');
    setActionNotice('');
    setError('');
    try {
      const response = await api.post(`/orders/${order.id}/admin-action/`, { action });
      setOrders((current) => {
        if (action === 'delete' && response.status === 204) {
          return current.filter((item) => item.id !== order.id);
        }
        return current.map((item) => (item.id === order.id ? response.data : item));
      });
      if (action === 'delete' && response.status !== 204) {
        setActionOrder(response.data);
        setActionNotice(response.data?.detail || 'The order has linked records, so it was discarded instead of permanently deleted.');
        return;
      }
      setActionOrder(null);
      setError('');
    } catch (err) {
      const canFallbackToCancel =
        action === 'delete' &&
        !['cancelled', 'delivered'].includes(order.status) &&
        axios.isAxiosError(err) &&
        [404, 405, 409, 500].includes(err.response?.status || 0);

      if (canFallbackToCancel) {
        try {
          const response = await api.post(`/orders/${order.id}/status/`, { status: 'cancelled' });
          setOrders((current) => current.map((item) => (item.id === order.id ? response.data : item)));
          setActionOrder(response.data);
          setActionNotice('Permanent delete was not available for this order, so it was discarded instead.');
          return;
        } catch (fallbackErr) {
          setActionError(getApiErrorMessage(fallbackErr, 'Could not discard this order after delete failed.'));
          return;
        }
      }

      setActionError(getApiErrorMessage(err, `Could not ${action === 'cancel' ? 'discard' : 'delete'} this order.`));
    } finally {
      setProcessingId(null);
      setProcessingAction('');
    }
  };

  if (loading) return <div className="p-xl text-[#8e8e93]">Loading orders...</div>;

  return (
    <div className="w-full flex flex-col h-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between md:items-end mb-xl gap-lg">
        <div>
          <h2 className="font-display-lg text-display-lg text-white mb-sm">All Orders</h2>
          <p className="font-body-md text-body-md text-[#8e8e93]">Manage and track active culinary requests.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-md">
          <div className="relative w-full sm:w-auto">
            <span className="material-symbols-outlined absolute left-md top-1/2 -translate-y-1/2 text-[#8e8e93]">search</span>
            <input 
              className="bg-[#222225] border border-white/10 text-white rounded-xl pl-[40px] pr-md py-sm focus:border-primary-container focus:ring-1 focus:ring-primary-container w-full sm:w-[280px] font-body-md text-body-md placeholder:text-[#8e8e93] transition-colors outline-none" 
              placeholder="Search orders..." 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button className="bg-white/5 text-white border border-white/10 font-body-md text-body-md px-lg py-sm rounded-xl hover:bg-white/10 transition-colors flex items-center justify-center gap-sm whitespace-nowrap">
            <span className="material-symbols-outlined">download</span>
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      {error ? (
        <div className="mb-md p-md bg-error/10 border border-error/20 text-error rounded-xl">
          {error}
        </div>
      ) : null}

      <div className="flex gap-md mb-xl border-b border-white/10 pb-md overflow-x-auto no-scrollbar">
        {['all', 'active', 'pending', 'completed'].map(f => (
          <button
            key={f}
            className={`font-body-md text-body-md pb-xs whitespace-nowrap transition-colors ${
              filter === f 
                ? 'text-primary-fixed border-b-2 border-primary-fixed font-bold' 
                : 'text-[#8e8e93] hover:text-white'
            }`}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All Orders' : f.charAt(0).toUpperCase() + f.slice(1)} ({getFilterCount(f)})
          </button>
        ))}
      </div>

      {/* Table Card */}
      <div className="glass-card rounded-[24px] shadow-lg border border-white/5 overflow-hidden flex-1">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/5 text-[#8e8e93] font-label-caps text-label-caps uppercase tracking-wider bg-[#222225]/50">
                <th className="p-lg font-medium">Order ID</th>
                <th className="p-lg font-medium">Timestamp</th>
                <th className="p-lg font-medium">Restaurant & Customer</th>
                <th className="p-lg font-medium">Amount</th>
                <th className="p-lg font-medium">Status</th>
                <th className="p-lg font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-xl text-center text-[#8e8e93]">
                    {orders.length === 0 ? 'No orders have been placed yet.' : 'No orders found matching your criteria.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map(order => (
                  <tr key={order.id} className="hover:bg-white/5 transition-colors group">
                    <td className="p-lg font-data-mono text-data-mono text-white">
                      #{order.id}
                    </td>
                    <td className="p-lg font-body-sm text-body-sm text-[#8e8e93]">
                      {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      <br/>
                      {new Date(order.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </td>
                    <td className="p-lg">
                      <div className="font-body-md text-body-md text-white font-medium">{order.restaurant_name || order.restaurant || 'Unknown Restaurant'}</div>
                      <div className="font-body-sm text-body-sm text-[#8e8e93] flex items-center gap-xs mt-1">
                        <span className="material-symbols-outlined text-[16px]">person</span> {order.customer_name || 'Guest User'}
                      </div>
                    </td>
                    <td className="p-lg font-data-mono text-data-mono text-white">Rs. {order.total}</td>
                    <td className="p-lg">
                      {getStatusBadge(order.status)}
                    </td>
                    <td className="p-lg text-right">
                      <button
                        type="button"
                        className="text-[#8e8e93] hover:text-white transition-colors"
                        onClick={() => {
                          setActionOrder(order);
                          setActionError('');
                          setActionNotice('');
                        }}
                        aria-label={`Open actions for order ${order.id}`}
                      >
                        <span className="material-symbols-outlined">more_horiz</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {actionOrder ? (
        <AdminActionDialog
          title={`Order #${actionOrder.id} actions`}
          description="Discard is the safest moderation action because it cancels the order and keeps payment/audit records intact. Delete is attempted only when records can be safely removed."
          error={actionError}
          notice={actionNotice}
          processingLabel={processingId === actionOrder.id ? `${processingAction === 'delete' ? 'Deleting' : 'Discarding'} order...` : ''}
          onClose={() => {
            setActionOrder(null);
            setActionError('');
            setActionNotice('');
          }}
          actions={[
            {
              label: 'Discard order',
              description: 'Cancel the order, release delivery assignment, and trigger refund flow when applicable.',
              icon: 'cancel',
              tone: 'danger',
              disabled: processingId === actionOrder.id || ['cancelled', 'delivered'].includes(actionOrder.status),
              onClick: () => void handleOrderAction(actionOrder, 'cancel'),
            },
            {
              label: 'Delete order permanently',
              description: 'Try to remove the order. If payment or audit records block deletion, it will be discarded instead.',
              icon: 'delete',
              tone: 'danger',
              confirmLabel: 'Click again to permanently delete',
              disabled: processingId === actionOrder.id,
              onClick: () => void handleOrderAction(actionOrder, 'delete'),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
