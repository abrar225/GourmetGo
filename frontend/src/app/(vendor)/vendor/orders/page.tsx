'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import debounce from 'lodash/debounce';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import { openRealtimeSocket } from '../../../../lib/realtime';

interface OrderItem {
  id: number;
  quantity: number;
  menu_item_name: string;
}

interface Order {
  id: number;
  total: string;
  status: string;
  customer_name?: string;
  delivery_partner?: string | null;
  delivery_status?: string | null;
  eta_minutes?: number | null;
  created_at: string;
  items: OrderItem[];
}

interface RestaurantRef {
  id: number;
}

const statusLabels: Record<string, string> = {
  placed: 'New',
  pending_payment: 'Pending Payment',
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  picked_up: 'Picked Up',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export default function VendorOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [assigningOrderId, setAssigningOrderId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'scheduled' | 'completed'>('active');

  const fetchVendorData = useCallback(async () => {
    try {
      const myRes = await api.get('/restaurants/manage/');
      const restaurants = extractResults<RestaurantRef>(myRes.data);
      if (restaurants.length > 0) {
        const id = restaurants[0].id;
        setRestaurantId(id);
        const ordersRes = await api.get(`/orders/restaurant/${id}/`);
        setOrders(extractResults<Order>(ordersRes.data));
        setError('');
      } else {
        setRestaurantId(null);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load orders'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const bootstrapTimer = setTimeout(() => {
      void fetchVendorData();
    }, 0);
    return () => {
      clearTimeout(bootstrapTimer);
    };
  }, [fetchVendorData]);

  const debouncedFetch = useMemo(
    () => debounce(() => { void fetchVendorData(); }, 1500),
    [fetchVendorData],
  );

  useEffect(() => {
    const closeSocket = openRealtimeSocket({
      path: '/ws/realtime/me/',
      onMessage: (payload) => {
        if (payload.scope !== 'order') {
          return;
        }
        debouncedFetch();
      },
    });
    return () => {
      closeSocket();
      debouncedFetch.cancel();
    };
  }, [debouncedFetch]);

  const updateOrderStatus = async (orderId: number, newStatus: string) => {
    try {
      await api.post(`/orders/${orderId}/status/`, { status: newStatus });

      if (newStatus === 'preparing') {
        try {
          await api.post(`/delivery/orders/${orderId}/auto-assign/`);
        } catch (assignError) {
          setError(
            getApiErrorMessage(
              assignError,
              'Order moved to preparing, but no delivery partner was auto-assigned yet.',
            ),
          );
        }
      }

      await fetchVendorData();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to update order status'));
    }
  };

  const autoAssignNearestPartner = async (orderId: number) => {
    setAssigningOrderId(orderId);
    setError('');
    try {
      await api.post(`/delivery/orders/${orderId}/auto-assign/`);
      await fetchVendorData();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Could not auto-assign a delivery partner.'));
    } finally {
      setAssigningOrderId(null);
    }
  };

  const activeOrders = useMemo(
    () => orders.filter((order) => ['placed', 'confirmed', 'preparing', 'picked_up', 'out_for_delivery'].includes(order.status)),
    [orders],
  );
  
  const completedOrders = useMemo(
    () => orders.filter((order) => ['delivered', 'cancelled'].includes(order.status)),
    [orders],
  );

  const displayedOrders = activeTab === 'active' ? activeOrders : activeTab === 'completed' ? completedOrders : [];

  if (loading) {
    return <div className="p-xl text-on-surface-variant">Loading orders...</div>;
  }

  if (!restaurantId) {
    return (
      <div className="bg-surface-container-lowest p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
        <h2 className="font-headline-sm text-headline-sm text-on-background mb-sm">No restaurant profile found</h2>
        <p className="font-body-md text-body-md text-on-surface-variant mb-md">
          Please create a restaurant profile in Settings to receive orders.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-xxl gap-lg">
        <div>
          <h2 className="font-display-lg text-display-lg text-primary mb-sm">Order Management</h2>
          <p className="font-body-lg text-body-lg text-on-surface-variant">Live overview of incoming and active culinary requests.</p>
        </div>
        <div className="flex items-center gap-md">
          <div className="bg-surface-container-highest px-md py-sm rounded-full flex items-center gap-sm">
            <div className="w-2 h-2 rounded-full bg-tertiary animate-pulse"></div>
            <span className="font-label-caps text-label-caps text-on-surface">ACCEPTING ORDERS</span>
          </div>
        </div>
      </header>

      {error && (
        <section className="bg-error-container text-on-error-container p-md rounded-[16px] mb-xl border border-error" role="alert">
          {error}
        </section>
      )}

      {/* Tabs */}
      <div className="flex gap-lg md:gap-xl border-b border-outline-variant mb-xl overflow-x-auto">
        <button 
          onClick={() => setActiveTab('active')}
          className={`font-headline-md text-headline-md whitespace-nowrap pb-sm px-sm transition-colors ${activeTab === 'active' ? 'text-primary border-b-2 border-primary' : 'text-on-surface-variant hover:text-primary opacity-70'}`}
        >
          Active <span className={`font-data-mono text-data-mono ml-xs ${activeTab === 'active' ? 'text-primary-container' : ''}`}>({activeOrders.length})</span>
        </button>
        <button 
          onClick={() => setActiveTab('scheduled')}
          className={`font-headline-md text-headline-md whitespace-nowrap pb-sm px-sm transition-colors ${activeTab === 'scheduled' ? 'text-primary border-b-2 border-primary' : 'text-on-surface-variant hover:text-primary opacity-70'}`}
        >
          Scheduled <span className="font-data-mono text-data-mono ml-xs">(0)</span>
        </button>
        <button 
          onClick={() => setActiveTab('completed')}
          className={`font-headline-md text-headline-md whitespace-nowrap pb-sm px-sm transition-colors ${activeTab === 'completed' ? 'text-primary border-b-2 border-primary' : 'text-on-surface-variant hover:text-primary opacity-70'}`}
        >
          Completed <span className="font-data-mono text-data-mono ml-xs">({completedOrders.length})</span>
        </button>
      </div>

      {/* Order Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-lg">
        {displayedOrders.length === 0 ? (
          <div className="col-span-full py-xl text-center text-on-surface-variant font-body-md">
            No {activeTab} orders at the moment.
          </div>
        ) : (
          displayedOrders.map(order => (
            <div key={order.id} className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] border border-outline-variant/20 flex flex-col h-full">
              <div className="flex justify-between items-start mb-md">
                <div>
                  <div className="flex items-center gap-sm mb-xs">
                    <span className="font-data-mono text-data-mono text-primary">#ORD-{order.id}</span>
                    <span className={`font-label-caps text-label-caps px-2 py-1 rounded-full flex items-center gap-xs ${
                      order.status === 'placed' ? 'bg-error-container text-on-error-container' :
                      order.status === 'preparing' ? 'bg-primary-fixed text-on-primary-fixed' :
                      order.status === 'confirmed' ? 'bg-secondary-container text-on-secondary-container' :
                      order.status === 'delivered' ? 'bg-tertiary-fixed text-on-tertiary-fixed' :
                      'bg-surface-variant text-on-surface-variant'
                    }`}>
                      {order.status === 'preparing' && <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>}
                      {statusLabels[order.status] || order.status.toUpperCase()}
                    </span>
                  </div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface">{order.customer_name || 'Guest Customer'}</h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-xs">
                    <span className="material-symbols-outlined text-[16px]">schedule</span> 
                    {new Date(order.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-headline-md text-headline-md text-primary">Rs. {order.total}</span>
                </div>
              </div>

              <div className="border-t border-b border-outline-variant/30 py-md mb-md flex-1">
                <ul className="space-y-sm">
                  {order.items.map(item => (
                    <li key={item.id} className="flex justify-between font-body-md text-body-md">
                      <span>{item.quantity}x {item.menu_item_name}</span>
                    </li>
                  ))}
                </ul>
                
                {order.delivery_partner && (
                  <div className="mt-sm pt-sm border-t border-outline-variant/10 flex items-center gap-sm">
                     <span className="material-symbols-outlined text-[18px] text-tertiary">two_wheeler</span>
                     <div className="flex flex-col">
                        <span className="font-body-sm text-on-surface-variant text-[12px]">Rider: {order.delivery_partner}</span>
                        {order.eta_minutes !== null && <span className="font-data-mono text-[12px] text-primary">ETA: {order.eta_minutes}m</span>}
                     </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-md mt-auto">
                {order.status === 'placed' && (
                  <>
                    <button 
                      onClick={() => void updateOrderStatus(order.id, 'confirmed')}
                      className="flex-1 bg-primary-container text-on-primary rounded-lg py-sm px-md font-body-md text-body-md font-bold hover:scale-[1.02] active:scale-95 transition-transform"
                    >
                      Accept & Confirm
                    </button>
                    <button 
                      onClick={() => void updateOrderStatus(order.id, 'cancelled')}
                      className="px-md py-sm border border-outline text-on-surface rounded-lg font-body-md text-body-md hover:bg-surface-container-highest transition-colors"
                    >
                      Decline
                    </button>
                  </>
                )}
                {order.status === 'confirmed' && (
                  <button 
                    onClick={() => void updateOrderStatus(order.id, 'preparing')}
                    className="flex-1 bg-primary text-on-primary rounded-lg py-sm px-md font-body-md text-body-md font-bold hover:scale-[1.02] active:scale-95 transition-transform"
                  >
                    Start Preparing
                  </button>
                )}
                {order.status === 'preparing' && !order.delivery_partner && (
                  <button 
                    onClick={() => void autoAssignNearestPartner(order.id)}
                    disabled={assigningOrderId === order.id}
                    className="flex-1 bg-secondary text-on-secondary rounded-lg py-sm px-md font-body-md text-body-md font-bold hover:scale-[1.02] active:scale-95 transition-transform disabled:opacity-50"
                  >
                    {assigningOrderId === order.id ? 'Assigning...' : 'Assign Rider'}
                  </button>
                )}
                {order.status === 'preparing' && order.delivery_partner && (
                   <button 
                    onClick={() => void updateOrderStatus(order.id, 'picked_up')}
                    className="flex-1 bg-tertiary text-on-tertiary rounded-lg py-sm px-md font-body-md text-body-md font-bold hover:scale-[1.02] active:scale-95 transition-transform"
                  >
                    Mark Ready for Pickup
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
