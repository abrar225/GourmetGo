'use client';

import React, { useEffect, useState } from 'react';
import api, { getApiErrorMessage } from '../../../../lib/api';

interface RiderProfile {
  vehicle_type: string;
  current_status: 'offline' | 'available' | 'busy' | string;
  is_available: boolean;
  current_location: string;
  latitude: string | null;
  longitude: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
}

export default function RiderProfilePage() {
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fetchProfile = async () => {
    try {
      const response = await api.get('/delivery/me/');
      setProfile(response.data);
      setError('');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load rider profile.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const response = await api.get('/delivery/me/');
        if (alive) setProfile(response.data);
      } catch (requestError) {
        if (alive) setError(getApiErrorMessage(requestError, 'Failed to load rider profile.'));
      } finally {
        if (alive) setLoading(false);
      }
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const updateField = (field: keyof RiderProfile, value: string | boolean) => {
    setProfile((current) => (current ? { ...current, [field]: value } : current));
  };

  const useLiveLocation = () => {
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
          setProfile((current) => {
            if (!current) return current;
            return {
              ...current,
              latitude,
              longitude,
              current_location: reverse.data.formatted_address || current.current_location,
            };
          });
        } catch {
          setProfile((current) => (current ? { ...current, latitude, longitude } : current));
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

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.patch('/delivery/me/', {
        ...profile,
        latitude: profile.latitude || null,
        longitude: profile.longitude || null,
      });
      setMessage('Rider profile updated.');
      await fetchProfile();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError, 'Could not update rider profile.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: 'var(--space-4)' }}>Loading rider profile...</div>;
  if (!profile) return <div style={{ padding: 'var(--space-4)' }}>Profile unavailable.</div>;

  return (
    <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
      <section className="glass-panel" style={{ padding: 'var(--space-4)' }}>
        <h2>Rider Profile</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>
          Keep your location and availability updated for nearest-order assignment.
        </p>
        <button className="btn btn-soft" style={{ marginTop: '0.8rem' }} onClick={useLiveLocation} disabled={locating}>
          {locating ? 'Detecting...' : 'Use my live location'}
        </button>
      </section>

      <section className="glass-panel" style={{ padding: 'var(--space-4)' }}>
        <form onSubmit={saveProfile} style={{ display: 'grid', gap: '0.75rem' }}>
          <input className="form-input" value={profile.current_location || ''} onChange={(event) => updateField('current_location', event.target.value)} placeholder="Current location / area" />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <input className="form-input" value={profile.latitude || ''} onChange={(event) => updateField('latitude', event.target.value)} placeholder="Latitude" />
            <input className="form-input" value={profile.longitude || ''} onChange={(event) => updateField('longitude', event.target.value)} placeholder="Longitude" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <input className="form-input" value={profile.emergency_contact_name || ''} onChange={(event) => updateField('emergency_contact_name', event.target.value)} placeholder="Emergency contact name" />
            <input className="form-input" value={profile.emergency_contact_phone || ''} onChange={(event) => updateField('emergency_contact_phone', event.target.value)} placeholder="Emergency contact phone" />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="checkbox"
              checked={profile.is_available}
              onChange={(event) => {
                const checked = event.target.checked;
                updateField('is_available', checked);
                updateField('current_status', checked ? 'available' : 'offline');
              }}
            />
            Available for new jobs
          </label>
          <button className="btn btn-primary" type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
        {error ? <div className="error-banner" role="alert" style={{ marginTop: '0.8rem' }}>{error}</div> : null}
        {message ? <div style={{ marginTop: '0.8rem', color: 'var(--color-success)' }}>{message}</div> : null}
      </section>
    </div>
  );
}
