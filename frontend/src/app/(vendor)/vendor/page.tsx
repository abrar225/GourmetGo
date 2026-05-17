'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import debounce from 'lodash/debounce';
import api, { extractResults, getApiErrorMessage } from '../../../lib/api';
import { openRealtimeSocket } from '../../../lib/realtime';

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

interface ChatMessage {
  id: number;
  sender_name: string;
  sender_role: string;
  message: string;
  created_at: string;
}

const statusLabels: Record<string, string> = {
  placed: 'Just Arrived',
  pending_payment: 'Pending Payment',
  confirmed: 'Confirmed',
  preparing: 'In Preparation',
  picked_up: 'Picked Up',
  out_for_delivery: 'En Route',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export default function VendorDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [restaurantId, setRestaurantId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [assigningOrderId, setAssigningOrderId] = useState<number | null>(null);
  const [chatByOrder, setChatByOrder] = useState<Record<number, ChatMessage[]>>({});
  const [chatLoadingOrderId, setChatLoadingOrderId] = useState<number | null>(null);
  const [openChatOrderId, setOpenChatOrderId] = useState<number | null>(null);
  const [chatDraftByOrder, setChatDraftByOrder] = useState<Record<number, string>>({});
  const [chatSendingOrderId, setChatSendingOrderId] = useState<number | null>(null);
  const openChatOrderIdRef = useRef<number | null>(null);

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
      setError(getApiErrorMessage(requestError, 'Failed to load vendor dashboard'));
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

  const loadChatMessages = useCallback(async (orderId: number, silent = false) => {
    if (!silent) {
      setError('');
    }
    try {
      const response = await api.get(`/orders/${orderId}/chat/`);
      setChatByOrder((current) => ({ ...current, [orderId]: extractResults<ChatMessage>(response.data) }));
    } catch (requestError) {
      if (!silent) {
        setError(getApiErrorMessage(requestError, 'Could not load customer chat for this order.'));
      }
    }
  }, []);

  useEffect(() => {
    openChatOrderIdRef.current = openChatOrderId;
  }, [openChatOrderId]);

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
        const incomingOrderId = Number(payload.order_id || 0);
        debouncedFetch();
        const currentChatOrderId = openChatOrderIdRef.current;
        if (incomingOrderId && currentChatOrderId && incomingOrderId === currentChatOrderId) {
          void loadChatMessages(currentChatOrderId, true);
        }
      },
    });
    return () => {
      closeSocket();
      debouncedFetch.cancel();
    };
  }, [debouncedFetch, loadChatMessages]);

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

  const toggleChat = async (order: Order) => {
    if (openChatOrderId === order.id) {
      setOpenChatOrderId(null);
      return;
    }

    setChatLoadingOrderId(order.id);
    await loadChatMessages(order.id, false);
    setOpenChatOrderId(order.id);
    setChatLoadingOrderId(null);
  };

  const sendMessage = async (orderId: number) => {
    const draft = (chatDraftByOrder[orderId] || '').trim();
    if (!draft) {
      return;
    }
    setChatSendingOrderId(orderId);
    setError('');
    try {
      await api.post(`/orders/${orderId}/chat/`, { message: draft });
      setChatDraftByOrder((current) => ({ ...current, [orderId]: '' }));
      await loadChatMessages(orderId, true);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Could not send message.'));
    } finally {
      setChatSendingOrderId(null);
    }
  };

  const activeOrders = useMemo(
    () => orders.filter((order) => !['delivered', 'cancelled'].includes(order.status)),
    [orders],
  );
  const placedOrders = activeOrders.filter((order) => order.status === 'placed');
  const preparingOrders = activeOrders.filter((order) => order.status === 'preparing');
  const enRouteOrders = activeOrders.filter((order) =>
    ['picked_up', 'out_for_delivery'].includes(order.status),
  );

  if (loading) {
    return <div className="p-xl">Loading live operations board...</div>;
  }

  if (!restaurantId) {
    return (
      <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
        <h2 className="font-headline-sm text-headline-sm text-on-background mb-sm">No restaurant profile found</h2>
        <p className="font-body-md text-body-md text-on-surface-variant mb-md">
          Complete onboarding and create your restaurant profile to start receiving orders.
        </p>
        <Link href="/vendor/settings">
          <button className="bg-primary text-on-primary py-sm px-lg rounded-[16px] font-body-md hover:scale-[1.02] transition-transform">
            Create Restaurant
          </button>
        </Link>
      </div>
    );
  }

  return (
    <>
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-xl gap-md">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-background mb-xs">Today&apos;s Overview</h2>
          <p className="font-body-md text-body-md text-on-surface-variant">Real-time performance and active orders.</p>
        </div>
        <div className="flex gap-md items-center">
          <span className="font-body-sm text-body-sm text-on-surface-variant bg-surface-container py-xs px-md rounded-full flex items-center gap-xs">
            <span className="material-symbols-outlined text-[16px] text-tertiary">check_circle</span>
            Store is Online
          </span>
        </div>
      </header>

      {error ? (
        <section className="bg-error-container text-on-error-container p-md rounded-[16px] mb-xl border border-error" role="alert">
          {error}
        </section>
      ) : null}

      {/* Top Stats Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-lg mb-xxl">
        <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col gap-sm">
          <div className="flex justify-between items-start">
            <span className="font-body-sm text-body-sm text-on-surface-variant">New Arrivals</span>
            <span className="material-symbols-outlined text-primary-container bg-surface-container-high p-xs rounded-full">receipt_long</span>
          </div>
          <div className="flex items-end gap-md">
            <span className="font-headline-md text-headline-md text-on-surface">{placedOrders.length}</span>
          </div>
        </div>
        <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col gap-sm">
          <div className="flex justify-between items-start">
            <span className="font-body-sm text-body-sm text-on-surface-variant">In Preparation</span>
            <span className="material-symbols-outlined text-primary-container bg-surface-container-high p-xs rounded-full">soup_kitchen</span>
          </div>
          <div className="flex items-end gap-md">
            <span className="font-headline-md text-headline-md text-on-surface">{preparingOrders.length}</span>
          </div>
        </div>
        <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col gap-sm">
          <div className="flex justify-between items-start">
            <span className="font-body-sm text-body-sm text-on-surface-variant">En Route</span>
            <span className="material-symbols-outlined text-primary-container bg-surface-container-high p-xs rounded-full">local_shipping</span>
          </div>
          <div className="flex items-end gap-md">
            <span className="font-headline-md text-headline-md text-on-surface">{enRouteOrders.length}</span>
          </div>
        </div>
        <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col gap-sm">
          <div className="flex justify-between items-start">
            <span className="font-body-sm text-body-sm text-on-surface-variant">Avg. Prep Time</span>
            <span className="material-symbols-outlined text-primary-container bg-surface-container-high p-xs rounded-full">schedule</span>
          </div>
          <div className="flex items-end gap-md">
            <span className="font-headline-md text-headline-md text-on-surface">18 <span className="text-body-md font-body-md text-on-surface-variant">min</span></span>
          </div>
        </div>
      </section>

      {/* Main Dashboard Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg mb-xxl">
        {/* Live Orders Panel */}
        <section className="lg:col-span-2 flex flex-col gap-md">
          <div className="flex justify-between items-center mb-sm">
            <h3 className="font-headline-sm text-headline-sm text-on-background">Live Orders</h3>
            <Link href="/vendor/orders" className="text-primary font-body-sm text-body-sm hover:underline">View All</Link>
          </div>

          {activeOrders.length === 0 ? (
            <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center py-xl">
               <span className="material-symbols-outlined text-[48px] text-surface-variant mb-md">inventory_2</span>
               <h4 className="font-headline-sm text-headline-sm text-on-surface">No active orders</h4>
               <p className="font-body-md text-body-md text-on-surface-variant">New orders will appear here automatically.</p>
            </div>
          ) : (
            activeOrders.map((order) => (
              <div key={order.id} className={`bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col gap-md ${order.status === 'placed' ? 'border-l-4 border-primary' : order.status === 'preparing' ? 'border-l-4 border-tertiary' : ''}`}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-md">
                  <div className="flex flex-col gap-xs">
                    <div className="flex items-center gap-sm">
                      <span className="font-data-mono text-data-mono text-on-surface-variant">#ORD-{order.id}</span>
                      <span className={`py-xs px-sm rounded-full font-label-caps text-label-caps ${
                        order.status === 'placed' ? 'bg-primary-fixed text-primary' : 
                        order.status === 'preparing' ? 'bg-surface-container text-tertiary' : 
                        'bg-surface-container text-on-surface-variant'
                      }`}>
                        {statusLabels[order.status] || order.status}
                      </span>
                    </div>
                    {order.customer_name ? (
                      <h4 className="font-body-lg text-body-lg text-on-surface font-medium">{order.customer_name}</h4>
                    ) : null}
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {order.items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-col sm:items-end gap-sm w-full sm:w-auto">
                    <span className="font-headline-sm text-headline-sm text-on-surface">Rs. {order.total}</span>
                    <div className="flex gap-sm">
                      {order.status === 'placed' && (
                        <>
                          <button className="bg-primary text-on-primary rounded-[16px] px-md py-sm font-body-sm" onClick={() => void updateOrderStatus(order.id, 'confirmed')}>Confirm</button>
                          <button className="bg-surface-container-highest text-on-surface-variant rounded-[16px] px-md py-sm font-body-sm" onClick={() => void updateOrderStatus(order.id, 'cancelled')}>Reject</button>
                        </>
                      )}
                      {order.status === 'confirmed' && (
                        <button className="bg-primary text-on-primary rounded-[16px] px-md py-sm font-body-sm" onClick={() => void updateOrderStatus(order.id, 'preparing')}>Start Preparing</button>
                      )}
                      {order.status === 'preparing' && !order.delivery_partner && (
                        <button className="bg-secondary text-on-secondary rounded-[16px] px-md py-sm font-body-sm" onClick={() => void autoAssignNearestPartner(order.id)} disabled={assigningOrderId === order.id}>
                          {assigningOrderId === order.id ? 'Assigning...' : 'Assign Rider'}
                        </button>
                      )}
                      <button className="bg-surface-container text-on-surface-variant rounded-[16px] px-md py-sm font-body-sm flex items-center gap-xs" onClick={() => void toggleChat(order)}>
                        <span className="material-symbols-outlined text-[16px]">chat</span>
                        {openChatOrderId === order.id ? 'Hide Chat' : 'Chat'}
                      </button>
                    </div>
                  </div>
                </div>

                {order.delivery_partner && (
                  <div className="bg-surface-bright rounded-lg p-sm flex items-center gap-md border border-outline-variant mt-sm">
                    <span className="material-symbols-outlined text-tertiary">two_wheeler</span>
                    <div className="flex flex-col">
                      <span className="font-body-sm text-body-sm text-on-surface-variant">Delivery Partner</span>
                      <span className="font-body-md text-body-md text-on-surface font-medium">{order.delivery_partner} ({order.delivery_status || 'assigned'})</span>
                    </div>
                    {order.eta_minutes !== null && (
                      <span className="ml-auto font-body-sm text-body-sm bg-surface-container-high py-xs px-sm rounded-md">ETA: {order.eta_minutes}m</span>
                    )}
                  </div>
                )}

                {openChatOrderId === order.id && (
                  <div className="mt-md border-t border-outline-variant pt-md flex flex-col gap-sm">
                    <strong className="text-on-surface font-body-md font-medium">Order Chat</strong>
                    <div className="flex flex-col gap-sm max-h-[210px] overflow-y-auto">
	                      {chatLoadingOrderId === order.id ? (
	                        <span className="text-on-surface-variant font-body-sm">Loading messages...</span>
	                      ) : (chatByOrder[order.id] || []).length === 0 ? (
	                        <span className="text-on-surface-variant font-body-sm">No messages yet.</span>
	                      ) : (
                        (chatByOrder[order.id] || []).map((message) => (
                          <div key={message.id} className="bg-surface-container-low rounded-[14px] p-sm">
                            <div className="flex justify-between items-center mb-1">
                              <strong className="text-primary text-[12px] uppercase tracking-wider">{message.sender_name}</strong>
                              <span className="text-on-surface-variant text-[12px]">{new Date(message.created_at).toLocaleTimeString()}</span>
                            </div>
                            <span className="text-on-surface text-[14px] whitespace-pre-wrap">{message.message}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="flex gap-sm mt-xs">
                      <textarea
                        className="flex-1 bg-surface-bright border border-outline-variant rounded-[16px] px-md py-sm font-body-sm text-on-surface focus:ring-2 focus:ring-primary focus:border-primary outline-none resize-y min-h-[60px]"
                        placeholder="Send message to customer..."
                        value={chatDraftByOrder[order.id] || ''}
                        onChange={(event) => setChatDraftByOrder((current) => ({ ...current, [order.id]: event.target.value }))}
                      />
                      <button
                        className="bg-primary text-on-primary rounded-[16px] px-lg font-body-sm flex items-center justify-center self-end h-[60px]"
                        onClick={() => void sendMessage(order.id)}
                        disabled={chatSendingOrderId === order.id}
                      >
                        <span className="material-symbols-outlined">send</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {/* Action Sidebar */}
        <section className="flex flex-col gap-lg">
          <div className="bg-[#FFFFFF] p-lg rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col">
            <h3 className="font-headline-sm text-headline-sm text-on-background mb-sm">Quick Actions</h3>
            <div className="flex flex-col gap-sm">
              <Link href="/vendor/settings" className="flex items-center gap-md p-md rounded-[16px] bg-surface-container-low hover:bg-surface-container-high transition-colors text-on-surface">
                 <span className="material-symbols-outlined text-tertiary">storefront</span>
                 <div className="flex flex-col">
                   <span className="font-body-md font-medium">Update Hours</span>
                   <span className="font-body-sm text-on-surface-variant">Change availability status</span>
                 </div>
              </Link>
              <Link href="/vendor/menu" className="flex items-center gap-md p-md rounded-[16px] bg-surface-container-low hover:bg-surface-container-high transition-colors text-on-surface">
                 <span className="material-symbols-outlined text-primary">restaurant_menu</span>
                 <div className="flex flex-col">
                   <span className="font-body-md font-medium">Menu Editor</span>
                   <span className="font-body-sm text-on-surface-variant">Update item availability</span>
                 </div>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
