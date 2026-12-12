'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import debounce from 'lodash/debounce';
import api, { extractResults, getApiErrorMessage } from '../../../lib/api';
import Symbol from '../../../components/ui/Symbol';
import { openRealtimeSocket } from '../../../lib/realtime';
import { useAuthStore } from '../../../store/useAuthStore';
import LiveTrackingMap from '../../../components/ui/LiveTrackingMap';

interface OrderItem {
  id: number;
  menu_item_name: string;
  quantity: number;
  total_price?: string;
}

interface Order {
  id: number;
  status: string;
  total: string;
  created_at: string;
  restaurant_name?: string;
  delivery_assignment_id?: number | null;
  delivery_partner?: string | null;
  delivery_status?: string | null;
  eta_minutes?: number | null;
  can_customer_chat?: boolean;
  items?: OrderItem[];
}

interface TrackingData {
  rider_latitude?: number;
  rider_longitude?: number;
  restaurant_latitude?: number;
  restaurant_longitude?: number;
  customer_latitude?: number;
  customer_longitude?: number;
  eta_minutes?: number;
  timeline?: TrackingEvent[];
}

interface TrackingEvent {
  latitude?: number;
  longitude?: number;
  status?: string;
  recorded_at?: string;
}

const activeStatuses = ['placed', 'confirmed', 'preparing', 'picked_up', 'out_for_delivery'];

function titleCase(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function money(value: string | number) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? `Rs. ${numeric.toFixed(2)}` : String(value);
}

export default function CustomerOrdersPage() {
  // ✅ Granular shallow selector
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [orders, setOrders] = useState<Order[]>([]);
  const [trackingRecord, setTracking] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [riderPosition, setRiderCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const trackingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setError('');
      const response = await api.get('/orders/');
      setOrders(extractResults<Order>(response.data));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Could not load orders.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const debouncedLoad = useMemo(
    () => debounce(() => { void loadOrders(true); }, 1500),
    [loadOrders],
  );

  const loadTracking = useCallback(async (assignmentId: number, signal: AbortSignal) => {
    try {
      const response = await api.get(`/delivery/assignments/${assignmentId}/tracking/`, { signal });
      if (signal.aborted) return;
      const data = response.data as TrackingData;
      setTracking(data);
      if (data.rider_latitude != null && data.rider_longitude != null) {
        setRiderCoords({ latitude: data.rider_latitude, longitude: data.rider_longitude });
      }
    } catch {
      if (!signal.aborted) setTracking(null);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const bootstrapTimer = setTimeout(() => {
      void loadOrders();
    }, 0);
    const closeSocket = openRealtimeSocket({
      path: '/ws/realtime/me/',
      onMessage: (payload) => {
        if (payload.scope === 'order' || payload.scope === 'delivery') debouncedLoad();
        if (payload.type === 'delivery_location_updated' && payload.latitude != null && payload.longitude != null) {
          setRiderCoords({ latitude: Number(payload.latitude), longitude: Number(payload.longitude) });
        }
      },
    });
    return () => {
      clearTimeout(bootstrapTimer);
      closeSocket();
      debouncedLoad.cancel();
    };
  }, [isAuthenticated, debouncedLoad, loadOrders]);

  const activeOrder = useMemo(
    () => orders.find((order) => activeStatuses.includes(order.status)) || null,
    [orders],
  );

  const assignmentId = activeOrder?.delivery_assignment_id;
  const [trackedId, setTrackedId] = useState(assignmentId);
  if (trackedId !== assignmentId) {
    setTrackedId(assignmentId);
    setTracking(null);
    setRiderCoords(null);
  }
  const tracking = assignmentId ? trackingRecord : null;
  const riderCoords = assignmentId ? riderPosition : null;

  useEffect(() => {
    if (!assignmentId) return;
    const controller = new AbortController();
    const firstPoll = setTimeout(() => { void loadTracking(assignmentId, controller.signal); }, 0);
    trackingIntervalRef.current = setInterval(() => { void loadTracking(assignmentId, controller.signal); }, 10000);
    return () => {
      clearTimeout(firstPoll);
      controller.abort();
      if (trackingIntervalRef.current) {
        clearInterval(trackingIntervalRef.current);
        trackingIntervalRef.current = null;
      }
    };
  }, [assignmentId, loadTracking]);

  const history = orders.filter((order) => !activeStatuses.includes(order.status));

  return (
    <>
      <header className="st-mobile-topbar">
        <Symbol name="filter_list" style={{ color: 'var(--st-primary)' }} />
        <h1 style={{ color: 'var(--st-primary)', fontSize: 24 }}>GourmeGo</h1>
        <div className="st-avatar" style={{ width: 40, height: 40 }}><div className="st-placeholder-media"><Symbol name="person" size={32} /></div></div>
      </header>

      <main className="st-tracking-main">
        {error ? <div className="st-auth-error" role="alert">{error}</div> : null}
        <section>
          <div className="st-section-head">
            <h1 style={{ fontSize: 36 }}>Live Order Tracking</h1>
            {activeOrder ? <span className="st-chip">Order #{activeOrder.id}</span> : null}
          </div>
          {activeOrder ? (
            <div className="st-tracking-grid">
              <LiveTrackingMap
                riderCoords={riderCoords}
                restaurantCoords={
                  tracking?.restaurant_latitude != null && tracking?.restaurant_longitude != null
                    ? { latitude: tracking.restaurant_latitude, longitude: tracking.restaurant_longitude }
                    : null
                }
                customerCoords={
                  tracking?.customer_latitude != null && tracking?.customer_longitude != null
                    ? { latitude: tracking.customer_latitude, longitude: tracking.customer_longitude }
                    : null
                }
                etaMinutes={activeOrder.eta_minutes ?? tracking?.eta_minutes ?? null}
                restaurantName={activeOrder.restaurant_name || undefined}
                customerAddress={activeOrder.delivery_partner || undefined}
                className="st-map-card"
              />

              <aside className="st-tracking-side">
                <section className="st-rider-card">
                  <h2 style={{ fontSize: 24 }}>Status</h2>
                  <div className="st-status-list">
                    {['placed', 'confirmed', 'preparing', 'out_for_delivery', 'delivered'].map((status) => {
                      const isCurrent = activeOrder.status === status || activeOrder.delivery_status === status;
                      const done = activeStatuses.indexOf(activeOrder.status) > activeStatuses.indexOf(status);
                      return (
                        <div className={`st-status-step ${isCurrent ? 'active' : done ? 'done' : ''}`} key={status} style={!isCurrent && !done ? { opacity: 0.42 } : undefined}>
                          <div className="st-status-dot"><Symbol name={isCurrent ? 'radio_button_checked' : done ? 'done' : 'circle'} size={16} /></div>
                          <div><strong style={isCurrent ? { color: 'var(--st-primary)' } : undefined}>{titleCase(status)}</strong><div className="st-label">{isCurrent ? 'Current status' : done ? 'Completed' : 'Pending'}</div></div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="st-rider-card">
                  <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 22 }}>
                    <div className="st-avatar" style={{ width: 56, height: 56 }}><div className="st-placeholder-media"><Symbol name="two_wheeler" size={36} /></div></div>
                    <div style={{ flex: 1 }}>
                      <strong style={{ fontFamily: '"Playfair Display", Georgia, serif' }}>{activeOrder.delivery_partner || 'Delivery partner pending'}</strong>
                      <div className="st-label">{activeOrder.delivery_status ? titleCase(activeOrder.delivery_status) : 'Assignment synced from backend'}</div>
                    </div>
                  </div>
                  {activeOrder.can_customer_chat ? (
                    <Link className="st-secondary-btn" href={`/orders/${activeOrder.id}/chat`}>Message</Link>
                  ) : null}
                </section>
              </aside>
            </div>
          ) : (
            <div className="st-summary-card">{loading ? 'Loading active order...' : 'No active orders are currently in progress.'}</div>
          )}
        </section>

        <section className="st-section" style={{ borderTop: '1px solid rgba(225,191,181,0.3)', paddingTop: 48 }}>
          <div className="st-section-head">
            <h2 style={{ fontSize: 32 }}>Order History</h2>
          </div>
          {history.length > 0 ? (
            <div className="st-history-grid">
              {history.map((order) => (
                <article className="st-history-card" key={order.id}>
                  <div className="st-history-media">
                    <div className="st-placeholder-media"><Symbol name="receipt_long" size={42} /></div>
                    <div className="st-history-title">
                      <strong>{order.restaurant_name || `Order #${order.id}`}</strong>
                      <span className="st-label" style={{ color: 'rgba(255,255,255,0.9)' }}>{new Date(order.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <div className="st-history-body">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                      <ul style={{ color: 'var(--st-on-variant)', listStyle: 'none', display: 'grid', gap: 6 }}>
                        {(order.items || []).slice(0, 3).map((item) => <li key={item.id}>{item.quantity}x {item.menu_item_name}</li>)}
                        {!order.items?.length ? <li>{titleCase(order.status)}</li> : null}
                      </ul>
                      <span className="st-price" style={{ color: 'var(--st-on-background)' }}>{money(order.total)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 18, paddingTop: 18, borderTop: '1px solid rgba(225,191,181,0.3)' }}>
                      <span className="st-label" style={{ color: 'var(--st-tertiary)' }}><Symbol name="check_circle" size={16} style={{ verticalAlign: 'middle' }} /> {titleCase(order.status)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="st-summary-card">{loading ? 'Loading order history...' : 'No completed orders are available yet.'}</div>
          )}
        </section>
      </main>
    </>
  );
}
