'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../../lib/api';
import { openRealtimeSocket } from '../../../lib/realtime';
import { useAuthStore } from '../../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';

interface ProfileOrder {
  id: number;
  status: string;
  restaurant_name: string;
  created_at: string;
  eta_minutes?: number | null;
  delivery_partner?: string | null;
  total: string;
}

const ACTIVE_STATUSES = ['placed', 'confirmed', 'preparing', 'picked_up', 'out_for_delivery'];

export default function CustomerProfilePage() {
  const router = useRouter();
  // ✅ Granular shallow selector — only re-renders when these values change
  const { user, isAuthenticated, isLoading, checkAuth, fetchProfile, logout } = useAuthStore(
    useShallow((s) => ({
      user: s.user,
      isAuthenticated: s.isAuthenticated,
      isLoading: s.isLoading,
      checkAuth: s.checkAuth,
      fetchProfile: s.fetchProfile,
      logout: s.logout,
    }))
  );
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    phone_number: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [activeOrders, setActiveOrders] = useState<ProfileOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  // ✅ Mount guard — checkAuth runs exactly once, not on every render
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (isLoading) {
      return;
    }
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    const timer = setTimeout(() => {
      setForm({
        first_name: user?.first_name || '',
        last_name: user?.last_name || '',
        phone_number: user?.phone_number || '',
      });
      setLoading(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [isAuthenticated, isLoading, router, user]);

  const fetchActiveOrders = async (silent = false) => {
    if (!silent) {
      setOrdersLoading(true);
    }
    try {
      const response = await api.get('/orders/');
      const allOrders = (response.data?.results || response.data || []) as ProfileOrder[];
      setActiveOrders(allOrders.filter((order) => ACTIVE_STATUSES.includes(order.status)));
    } catch {
      // Keep profile page functional even if order polling fails temporarily.
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    const bootstrapTimer = setTimeout(() => {
      void fetchActiveOrders();
    }, 0);
    return () => {
      clearTimeout(bootstrapTimer);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }
    const closeSocket = openRealtimeSocket({
      path: '/ws/realtime/me/',
      onMessage: (payload) => {
        if (payload.scope === 'order') {
          void fetchActiveOrders(true);
        }
      },
    });
    return closeSocket;
  }, [isAuthenticated]);

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.patch('/auth/me/', form);
      await fetchProfile();
      setMessage('Profile updated successfully.');
    } catch (saveError) {
      setError(getApiErrorMessage(saveError, 'Could not update profile.'));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !isAuthenticated) return null;
  if (loading) return <div style={{ padding: 'var(--space-6)' }}>Loading profile...</div>;

  const displayName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || 'GourmeGo customer';
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="st-page" style={{ minHeight: '100vh' }}>
      <div style={{ maxWidth: '860px', margin: '0 auto', padding: 'var(--space-6)' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <h1>My Profile</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.4rem' }}>
            Manage account details and saved addresses for faster checkout.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="st-btn st-btn-secondary" type="button" onClick={() => router.back()}>Back</button>
          <Link href="/"><button className="st-btn st-btn-secondary" type="button">Home</button></Link>
          <Link href="/orders"><button className="st-btn st-btn-primary" type="button">Orders</button></Link>
        </div>
      </header>

      <section className="glass-panel" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <div
          aria-hidden="true"
          style={{
            width: 58,
            height: 58,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            background: 'var(--st-primary)',
            color: '#fff',
            fontWeight: 800,
            fontSize: '1.1rem',
            flex: '0 0 auto',
          }}
        >
          {initials}
        </div>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{displayName}</h2>
          <p style={{ marginTop: '0.25rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.email}</p>
        </div>
      </section>

      <section className="glass-panel" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
        <form onSubmit={saveProfile} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
          <input
            className="form-input"
            placeholder="First Name"
            value={form.first_name}
            onChange={(event) => setForm((current) => ({ ...current, first_name: event.target.value }))}
          />
          <input
            className="form-input"
            placeholder="Last Name"
            value={form.last_name}
            onChange={(event) => setForm((current) => ({ ...current, last_name: event.target.value }))}
          />
          <input
            className="form-input"
            style={{ gridColumn: '1 / -1' }}
            placeholder="Phone Number"
            value={form.phone_number}
            onChange={(event) => setForm((current) => ({ ...current, phone_number: event.target.value }))}
          />
          <button className="btn btn-primary" type="submit" disabled={saving} style={{ gridColumn: '1 / -1' }}>
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
        {error ? <div className="error-banner" role="alert" style={{ marginTop: '0.8rem' }}>{error}</div> : null}
        {message ? <div style={{ marginTop: '0.8rem', color: 'var(--color-success)' }}>{message}</div> : null}
      </section>

      <section className="glass-panel" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
        <h3>Address Book</h3>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          Add Home, Work, Office, and Other addresses with live location coordinates.
        </p>
        <div style={{ marginTop: '0.9rem', display: 'flex', gap: '0.6rem' }}>
          <Link href="/profile/addresses">
            <button className="st-btn st-btn-primary" style={{ minWidth: '160px' }}>Manage Addresses</button>
          </Link>
          <Link href="/checkout">
            <button className="st-btn st-btn-secondary">Go to Checkout</button>
          </Link>
        </div>
      </section>

      <section className="glass-panel" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)' }}>
        <h3>Pinned Live Orders</h3>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          Your active deliveries stay pinned here and refresh automatically.
        </p>
        {ordersLoading ? (
          <p style={{ color: 'var(--text-muted)', marginTop: '0.7rem' }}>Loading active orders...</p>
        ) : activeOrders.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', marginTop: '0.7rem' }}>No active orders right now.</p>
        ) : (
          <div style={{ display: 'grid', gap: '0.7rem', marginTop: '0.8rem' }}>
            {activeOrders.map((order) => (
              <div key={order.id} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.8rem', alignItems: 'center' }}>
                  <div>
                    <strong>Order #{order.id}</strong>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{order.restaurant_name}</p>
                  </div>
                  <span className="chip chip-dark">{order.status.replace('_', ' ')}</span>
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                  {order.eta_minutes !== null && order.eta_minutes !== undefined ? (
                    <span className="chip chip-cream">ETA {order.eta_minutes} min</span>
                  ) : null}
                  {order.delivery_partner ? <span className="chip chip-cream">Rider: {order.delivery_partner}</span> : null}
                  <span style={{ marginLeft: 'auto', fontWeight: 700 }}>Rs. {order.total}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: '0.9rem' }}>
          <Link href="/orders">
            <button className="btn btn-primary">Open Live Tracking</button>
          </Link>
        </div>
      </section>

      <section className="glass-panel" style={{ padding: 'var(--space-4)', marginTop: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <h3>Account</h3>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          Sign out from this device. Your profile, addresses, and orders stay saved.
        </p>
        <button className="st-btn st-btn-primary" type="button" onClick={logout} style={{ marginTop: '0.9rem', width: '100%', background: 'var(--st-error)', border: 'none' }}>
          Logout
        </button>
      </section>
      </div>
    </div>
  );
}
