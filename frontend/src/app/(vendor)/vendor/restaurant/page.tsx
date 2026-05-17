'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';

interface Restaurant {
  id: number;
  name: string;
  description: string;
  address: string;
  cuisine: string;
  latitude?: string | null;
  longitude?: string | null;
}

export default function VendorRestaurantPage() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    address: '',
    cuisine: '',
    latitude: '',
    longitude: '',
  });
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const response = await api.get('/restaurants/manage/');
        if (alive) setRestaurants(extractResults<Restaurant>(response.data));
      } catch (requestError) {
        if (alive) setError(getApiErrorMessage(requestError, 'Failed to load restaurant profiles'));
      } finally {
        if (alive) setLoading(false);
      }
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const handleSave = async () => {
    if (!formData.name.trim()) {
      setError('Restaurant name is required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = await api.post('/restaurants/manage/', {
        ...formData,
        latitude: formData.latitude ? Number(formData.latitude) : null,
        longitude: formData.longitude ? Number(formData.longitude) : null,
      });
      setRestaurants((current) => [...current, response.data]);
      setShowForm(false);
      setFormData({ name: '', description: '', address: '', cuisine: '', latitude: '', longitude: '' });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to create restaurant'));
    } finally {
      setSaving(false);
    }
  };

  const useCurrentLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not available in this browser.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude.toFixed(6);
        const longitude = position.coords.longitude.toFixed(6);
        try {
          const reverse = await api.get('/auth/addresses/reverse-geocode/', {
            params: { lat: latitude, lng: longitude },
          });
          setFormData((current) => ({
            ...current,
            address: reverse.data.formatted_address || current.address,
            latitude,
            longitude,
          }));
        } catch {
          setFormData((current) => ({ ...current, latitude, longitude }));
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setError('Location permission denied.');
      },
    );
  };

  if (loading) return <div style={{ padding: 'var(--space-6)' }}>Loading restaurant profiles...</div>;

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <section className="glass-panel" style={{ borderRadius: '28px', padding: '1rem', display: 'flex', justifyContent: 'space-between', gap: '0.9rem', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '2.2rem', color: '#fff4ea' }}>My Restaurants</h2>
          <p className="muted-copy">Manage profile details, menu ownership, and service footprint.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + Add Restaurant
        </button>
      </section>

      {showForm ? (
        <section className="surface-card section-shell">
          <h3 style={{ color: '#1f170f', fontSize: '2rem' }}>Add New Restaurant</h3>
          <p style={{ color: '#6d6157', marginTop: '0.35rem' }}>
            Complete core identity first, then set hours and delivery zones in settings.
          </p>
          <button className="btn btn-soft" style={{ marginTop: '0.8rem' }} onClick={useCurrentLocation} type="button" disabled={locating}>
            {locating ? 'Detecting location...' : 'Use current restaurant location'}
          </button>

          {error ? <div className="error-banner" role="alert" style={{ marginTop: '0.9rem' }}>{error}</div> : null}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginTop: '1rem' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="field-label">Restaurant Name *</div>
              <input className="input-shell" placeholder="The Gilded Fork" value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="field-label">Description</div>
              <textarea className="form-input" placeholder="Describe your food style and atmosphere." rows={3} value={formData.description} onChange={(event) => setFormData({ ...formData, description: event.target.value })} style={{ padding: '0.8rem 1rem' }} />
            </div>
            <div>
              <div className="field-label">Address</div>
              <input className="input-shell" placeholder="Full address" value={formData.address} onChange={(event) => setFormData({ ...formData, address: event.target.value })} />
            </div>
            <div>
              <div className="field-label">Cuisine Type</div>
              <input className="input-shell" placeholder="Italian, Indian, Sushi..." value={formData.cuisine} onChange={(event) => setFormData({ ...formData, cuisine: event.target.value })} />
            </div>
            <div>
              <div className="field-label">Latitude</div>
              <input className="input-shell" placeholder="19.076000" value={formData.latitude} onChange={(event) => setFormData({ ...formData, latitude: event.target.value })} />
            </div>
            <div>
              <div className="field-label">Longitude</div>
              <input className="input-shell" placeholder="72.877700" value={formData.longitude} onChange={(event) => setFormData({ ...formData, longitude: event.target.value })} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.7rem', marginTop: '1rem' }}>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Creating...' : 'Create Restaurant'}
            </button>
            <button className="btn btn-soft" onClick={() => { setShowForm(false); setError(''); }}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      {restaurants.length === 0 && !showForm ? (
        <section className="vendor-content-card">
          <h3 style={{ color: '#fff4ea', fontSize: '2rem' }}>No restaurant profile yet</h3>
          <p className="muted-copy" style={{ marginTop: '0.4rem' }}>
            Start by creating your first restaurant, then configure menu and delivery setup.
          </p>
          <button className="btn btn-primary" style={{ marginTop: '0.9rem' }} onClick={() => setShowForm(true)}>
            Add Your First Restaurant
          </button>
        </section>
      ) : null}

      {restaurants.map((restaurant) => (
        <section key={restaurant.id} className="vendor-content-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'start' }}>
            <div>
              <h3 style={{ color: '#fff4ea', fontSize: '2rem' }}>{restaurant.name}</h3>
              <p className="muted-copy" style={{ marginTop: '0.35rem' }}>
                {restaurant.description || 'No description yet.'}
              </p>
              <p style={{ marginTop: '0.6rem', color: '#c7b9a8' }}>
                {restaurant.address || 'No address'} · {restaurant.cuisine || 'No cuisine'}
              </p>
              {restaurant.latitude && restaurant.longitude ? (
                <p style={{ marginTop: '0.35rem', color: '#b9a892', fontSize: '0.86rem' }}>
                  Location: {restaurant.latitude}, {restaurant.longitude}
                </p>
              ) : null}
            </div>
            <Link href="/vendor/menu">
              <button className="btn btn-secondary">Manage Menu</button>
            </Link>
          </div>
        </section>
      ))}
    </div>
  );
}
