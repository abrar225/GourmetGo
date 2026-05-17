'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import { useAuthStore } from '../../../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';

interface Address {
  id: number;
  label: string;
  recipient_name: string;
  phone_number: string;
  line_1: string;
  line_2: string;
  landmark: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: string | null;
  longitude: string | null;
  is_default: boolean;
}

export default function CustomerAddressesPage() {
  const router = useRouter();
  // ✅ Granular shallow selector
  const { isAuthenticated, isLoading: authLoading, checkAuth } = useAuthStore(
    useShallow((s) => ({
      isAuthenticated: s.isAuthenticated,
      isLoading: s.isLoading,
      checkAuth: s.checkAuth,
    }))
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [form, setForm] = useState({
    label: 'Home',
    recipient_name: '',
    phone_number: '',
    line_1: '',
    line_2: '',
    landmark: '',
    city: '',
    state: '',
    postal_code: '',
    latitude: '',
    longitude: '',
    is_default: true,
  });

  const fetchAddresses = useCallback(async () => {
    try {
      const response = await api.get('/auth/addresses/');
      setAddresses(extractResults<Address>(response.data));
      setError('');
    } catch (fetchError) {
      setError(getApiErrorMessage(fetchError, 'Failed to load addresses.'));
    } finally {
      setLoading(false);
    }
  }, []);

  // ✅ Mount guard — checkAuth runs exactly once
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    const timer = setTimeout(() => {
      void fetchAddresses();
    }, 0);
    return () => clearTimeout(timer);
  }, [authLoading, fetchAddresses, isAuthenticated, router]);

  const updateField = (field: keyof typeof form, value: string | boolean) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const useCurrentLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not available in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude.toFixed(6);
        const longitude = position.coords.longitude.toFixed(6);
        try {
          const reverse = await api.get('/auth/addresses/reverse-geocode/', {
            params: { lat: latitude, lng: longitude },
          });
          setForm((current) => ({
            ...current,
            line_1: reverse.data.line_1 || current.line_1,
            city: reverse.data.city || current.city,
            state: reverse.data.state || current.state,
            postal_code: reverse.data.postal_code || current.postal_code,
            latitude,
            longitude,
          }));
        } catch (reverseError) {
          setForm((current) => ({ ...current, latitude, longitude }));
          setError(
            getApiErrorMessage(
              reverseError,
              'Location captured but reverse geocoding failed. Please complete address fields manually.',
            ),
          );
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setError('Location permission is required to auto-fill your address.');
      },
    );
  };

  const handleCreateAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/auth/addresses/', {
        ...form,
        latitude: form.latitude || null,
        longitude: form.longitude || null,
      });
      setForm({
        label: 'Home',
        recipient_name: '',
        phone_number: '',
        line_1: '',
        line_2: '',
        landmark: '',
        city: '',
        state: '',
        postal_code: '',
        latitude: '',
        longitude: '',
        is_default: false,
      });
      await fetchAddresses();
    } catch (createError) {
      setError(getApiErrorMessage(createError, 'Could not save this address.'));
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthenticated) return null;
  if (loading) return <div style={{ padding: 'var(--space-6)' }}>Loading addresses...</div>;

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: 'var(--space-6)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-5)' }}>
        <h1>Saved Addresses</h1>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button className="btn btn-soft" type="button" onClick={() => router.back()}>Back</button>
          <Link href="/profile"><button className="btn btn-secondary" type="button">Profile</button></Link>
          <Link href="/"><button className="btn btn-soft" type="button">Home</button></Link>
          <button className="btn btn-primary" type="button" onClick={() => router.push('/checkout')}>Checkout</button>
        </div>
      </div>

      {error ? (
        <div className="error-banner" role="alert" style={{ marginBottom: 'var(--space-4)' }}>
          {error}
        </div>
      ) : null}

      <section className="glass-panel" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 style={{ marginBottom: 'var(--space-3)' }}>Add New Address</h3>
        <button className="btn btn-soft" type="button" onClick={useCurrentLocation} disabled={locating} style={{ marginBottom: 'var(--space-3)' }}>
          {locating ? 'Detecting location...' : 'Use my live location'}
        </button>
        <form onSubmit={handleCreateAddress} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--space-3)' }}>
          <input className="form-input" placeholder="Label (Home/Work)" value={form.label} onChange={(e) => updateField('label', e.target.value)} required />
          <input className="form-input" placeholder="Recipient Name" value={form.recipient_name} onChange={(e) => updateField('recipient_name', e.target.value)} required />
          <input className="form-input" placeholder="Phone Number" value={form.phone_number} onChange={(e) => updateField('phone_number', e.target.value)} required />
          <input className="form-input" placeholder="Postal Code" value={form.postal_code} onChange={(e) => updateField('postal_code', e.target.value)} required />
          <input className="form-input" style={{ gridColumn: '1 / -1' }} placeholder="Address Line 1" value={form.line_1} onChange={(e) => updateField('line_1', e.target.value)} required />
          <input className="form-input" style={{ gridColumn: '1 / -1' }} placeholder="Address Line 2 (optional)" value={form.line_2} onChange={(e) => updateField('line_2', e.target.value)} />
          <input className="form-input" placeholder="Landmark (optional)" value={form.landmark} onChange={(e) => updateField('landmark', e.target.value)} />
          <input className="form-input" placeholder="City" value={form.city} onChange={(e) => updateField('city', e.target.value)} required />
          <input className="form-input" placeholder="State" value={form.state} onChange={(e) => updateField('state', e.target.value)} required />
          <input className="form-input" placeholder="Latitude (optional)" value={form.latitude} onChange={(e) => updateField('latitude', e.target.value)} />
          <input className="form-input" placeholder="Longitude (optional)" value={form.longitude} onChange={(e) => updateField('longitude', e.target.value)} />
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input type="checkbox" checked={form.is_default} onChange={(e) => updateField('is_default', e.target.checked)} />
            Set as default address
          </label>
          <button className="btn btn-primary" type="submit" disabled={saving} style={{ gridColumn: '1 / -1' }}>
            {saving ? 'Saving...' : 'Save Address'}
          </button>
        </form>
      </section>

      <section className="glass-panel" style={{ padding: 'var(--space-4)' }}>
        <h3 style={{ marginBottom: 'var(--space-3)' }}>Your Address Book</h3>
        {addresses.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No addresses saved yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
            {addresses.map((address) => (
              <div key={address.id} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)' }}>
                <strong>{address.label}</strong>
                {address.is_default ? <span style={{ marginLeft: '0.5rem', color: 'var(--color-success)' }}>(Default)</span> : null}
                <p style={{ marginTop: '0.4rem' }}>{address.recipient_name} · {address.phone_number}</p>
                <p style={{ color: 'var(--text-muted)' }}>
                  {[address.line_1, address.line_2, address.landmark, address.city, address.state, address.postal_code].filter(Boolean).join(', ')}
                </p>
                {address.latitude && address.longitude ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    Location: {address.latitude}, {address.longitude}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
