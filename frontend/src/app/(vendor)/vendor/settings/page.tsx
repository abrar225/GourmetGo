'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import axios from 'axios';
import api, { extractResults } from '../../../../lib/api';
import { resolveMediaUrl } from '../../../../lib/media';

interface RestaurantSummary {
  id: number;
  name: string;
  cuisine: string;
  is_active: boolean;
  logo_image_url: string;
  cover_image_url: string;
}

interface OperatingHour {
  id: number;
  day_of_week: number;
  day_name: string;
  opens_at: string;
  closes_at: string;
  is_closed: boolean;
}

interface DeliveryZone {
  id: number;
  name: string;
  postal_codes: string;
  postal_code_list: string[];
  delivery_fee: string;
  min_order_value: string;
  free_delivery_threshold: string | null;
  is_active: boolean;
}

const dayOptions = [
  { value: 0, label: 'Monday' },
  { value: 1, label: 'Tuesday' },
  { value: 2, label: 'Wednesday' },
  { value: 3, label: 'Thursday' },
  { value: 4, label: 'Friday' },
  { value: 5, label: 'Saturday' },
  { value: 6, label: 'Sunday' },
];

export default function VendorSettingsPage() {
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<number | null>(null);
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [hourForm, setHourForm] = useState({
    day_of_week: 0,
    opens_at: '09:00',
    closes_at: '22:00',
    is_closed: false,
  });
  const [zoneForm, setZoneForm] = useState({
    name: '',
    postal_codes: '',
    delivery_fee: '40.00',
    min_order_value: '0.00',
    free_delivery_threshold: '',
    is_active: true,
  });

  const loadRestaurants = async () => {
    const response = await api.get('/restaurants/manage/');
    const list = extractResults<RestaurantSummary>(response.data);
    setRestaurants(list);
    return list;
  };

  const loadRestaurantSettings = async (restaurantId: number) => {
    const [hoursResponse, zonesResponse] = await Promise.all([
      api.get(`/restaurants/manage/${restaurantId}/operating-hours/`),
      api.get(`/restaurants/manage/${restaurantId}/delivery-zones/`),
    ]);

    setOperatingHours(extractResults<OperatingHour>(hoursResponse.data));
    setDeliveryZones(extractResults<DeliveryZone>(zonesResponse.data));
  };

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const list = await loadRestaurants();
        if (list.length > 0) {
          setSelectedRestaurantId(list[0].id);
          await loadRestaurantSettings(list[0].id);
        }
      } catch (error: unknown) {
        if (axios.isAxiosError(error) && error.response?.status === 403) {
          setFeedback('Access denied. Please ensure you are logged in as a verified restaurant owner.');
        } else {
          setFeedback('Could not load restaurant settings. Please try again.');
        }
      } finally {
        setLoading(false);
      }
    };

    void bootstrap();
  }, []);

  const handleRestaurantSelection = async (restaurantId: number) => {
    setSelectedRestaurantId(restaurantId);
    setLoading(true);
    try {
      await loadRestaurantSettings(restaurantId);
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to load selected restaurant settings', error);
      setFeedback('Could not load settings for that restaurant.');
    } finally {
      setLoading(false);
    }
  };

  const handleRestaurantImageUpload = async (field: 'logo_image' | 'cover_image', file: File | null) => {
    if (!selectedRestaurantId || !file) return;

    setSaving(true);
    setFeedback('');
    try {
      const payload = new FormData();
      payload.append(field, file);
      await api.patch(`/restaurants/manage/${selectedRestaurantId}/`, payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const list = await loadRestaurants();
      if (!list.some((restaurant) => restaurant.id === selectedRestaurantId)) {
        setSelectedRestaurantId(list[0]?.id || null);
      }
      setFeedback(field === 'logo_image' ? 'Logo updated.' : 'Cover image updated.');
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to update restaurant image', error);
      setFeedback(field === 'logo_image' ? 'Could not update logo.' : 'Could not update cover image.');
    } finally {
      setTimeout(() => setFeedback(''), 3000);
      setSaving(false);
    }
  };

  const handleCreateOperatingHour = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRestaurantId) {
      return;
    }

    setSaving(true);
    setFeedback('');
    try {
      await api.post(`/restaurants/manage/${selectedRestaurantId}/operating-hours/`, hourForm);
      await loadRestaurantSettings(selectedRestaurantId);
      setFeedback('Operating hours updated.');
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to create operating hour', error);
      setFeedback('Could not save operating hours.');
    } finally {
      setTimeout(() => setFeedback(''), 3000);
      setSaving(false);
    }
  };

  const handleDeleteOperatingHour = async (hourId: number) => {
    if (!selectedRestaurantId) {
      return;
    }

    setSaving(true);
    setFeedback('');
    try {
      await api.delete(`/restaurants/manage/${selectedRestaurantId}/operating-hours/${hourId}/`);
      await loadRestaurantSettings(selectedRestaurantId);
      setFeedback('Operating hour removed.');
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to delete operating hour', error);
      setFeedback('Could not remove operating hour.');
    } finally {
      setTimeout(() => setFeedback(''), 3000);
      setSaving(false);
    }
  };

  const handleCreateZone = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRestaurantId) {
      return;
    }

    setSaving(true);
    setFeedback('');
    try {
      await api.post(`/restaurants/manage/${selectedRestaurantId}/delivery-zones/`, {
        ...zoneForm,
        free_delivery_threshold: zoneForm.free_delivery_threshold || null,
      });
      await loadRestaurantSettings(selectedRestaurantId);
      setZoneForm({
        name: '',
        postal_codes: '',
        delivery_fee: '40.00',
        min_order_value: '0.00',
        free_delivery_threshold: '',
        is_active: true,
      });
      setFeedback('Delivery zone saved.');
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to create delivery zone', error);
      setFeedback('Could not save delivery zone.');
    } finally {
      setTimeout(() => setFeedback(''), 3000);
      setSaving(false);
    }
  };

  const handleDeleteZone = async (zoneId: number) => {
    if (!selectedRestaurantId) {
      return;
    }

    setSaving(true);
    setFeedback('');
    try {
      await api.delete(`/restaurants/manage/${selectedRestaurantId}/delivery-zones/${zoneId}/`);
      await loadRestaurantSettings(selectedRestaurantId);
      setFeedback('Delivery zone removed.');
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error('Failed to delete delivery zone', error);
      setFeedback('Could not remove delivery zone.');
    } finally {
      setTimeout(() => setFeedback(''), 3000);
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-xl text-on-surface-variant">Loading restaurant settings...</div>;
  }

  if (restaurants.length === 0 || !selectedRestaurantId) {
    return <div className="p-xl text-on-surface-variant">Create a restaurant first to manage hours and delivery zones.</div>;
  }

  const selectedRestaurant = restaurants.find(r => r.id === selectedRestaurantId);
  const coverImage = resolveMediaUrl(selectedRestaurant?.cover_image_url) || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?ixlib=rb-4.0.3&auto=format&fit=crop&w=1400&q=80';
  const logoImage = resolveMediaUrl(selectedRestaurant?.logo_image_url) || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?ixlib=rb-4.0.3&auto=format&fit=crop&w=200&q=80';

  return (
    <>
      {/* Page Header */}
      <header className="mb-xxl flex flex-col md:flex-row md:items-end justify-between gap-md">
        <div>
          <h2 className="font-display-lg text-display-lg text-on-surface mb-xs">Settings</h2>
          <p className="font-body-lg text-body-lg text-on-surface-variant">Manage your editorial profile and operational preferences.</p>
        </div>
        <div className="flex gap-md items-center">
          <select
            value={selectedRestaurantId}
            onChange={(event) => void handleRestaurantSelection(Number(event.target.value))}
            className="px-md py-sm rounded-[16px] border border-outline-variant bg-surface-container-lowest text-on-surface font-body-md focus:ring-primary focus:border-primary"
          >
            {restaurants.map((restaurant) => (
              <option key={restaurant.id} value={restaurant.id}>
                {restaurant.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {feedback && (
        <div className="mb-lg p-md bg-tertiary-fixed text-on-tertiary-fixed rounded-lg border border-tertiary shadow-sm transition-all">
          {feedback}
        </div>
      )}

      {/* Bento Grid Layout for Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg lg:gap-xl">
        {/* Store Profile Section (Spans 8 cols) */}
        <section className="lg:col-span-8 bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] overflow-hidden flex flex-col">
          {/* Cover Image Area */}
          <div className="h-48 relative">
            <Image
              alt="Store Cover"
              className="w-full h-full object-cover"
              src={coverImage}
              fill
              sizes="(min-width: 1024px) 67vw, 100vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>
            <label className="absolute top-md right-md bg-white/20 backdrop-blur-md text-white px-md py-xs rounded-full font-body-sm flex items-center gap-xs hover:bg-white/30 transition-colors cursor-pointer">
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={saving}
                onChange={(event) => void handleRestaurantImageUpload('cover_image', event.target.files?.[0] || null)}
              />
              <span className="material-symbols-outlined text-[16px]">edit</span> Change Cover
            </label>
          </div>
          <div className="p-lg lg:p-xl flex-1 relative -mt-12">
            <div className="flex items-end gap-lg mb-xl relative z-10">
              <div className="w-24 h-24 rounded-2xl overflow-hidden border-4 border-surface-container-lowest shadow-md bg-surface">
                <Image
                  alt="Logo"
                  className="w-full h-full object-cover"
                  src={logoImage}
                  width={96}
                  height={96}
                />
              </div>
              <label className="mb-sm text-primary font-body-sm font-medium hover:underline cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={saving}
                  onChange={(event) => void handleRestaurantImageUpload('logo_image', event.target.files?.[0] || null)}
                />
                Update Logo
              </label>
            </div>
            <h3 className="font-headline-md text-headline-md text-on-surface border-b border-surface-variant pb-sm mb-lg">Store Profile</h3>
            <div className="space-y-lg">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
                <div className="space-y-xs">
                  <label className="font-label-caps text-label-caps text-on-surface-variant block">Store Name</label>
                  <input readOnly className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm" type="text" value={selectedRestaurant?.name || ''} />
                </div>
                <div className="space-y-xs">
                  <label className="font-label-caps text-label-caps text-on-surface-variant block">Cuisine Category</label>
                  <input readOnly className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm" type="text" value={selectedRestaurant?.cuisine || ''} />
                </div>
              </div>
              <div className="space-y-xs">
                <label className="font-label-caps text-label-caps text-on-surface-variant block">Status</label>
                <div className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface shadow-sm">
                   {selectedRestaurant?.is_active ? 'Active' : 'Inactive'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column Stack */}
        <div className="lg:col-span-4 space-y-lg lg:space-y-xl flex flex-col">
          {/* Add Operating Hour Form */}
          <section className="bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] p-lg lg:p-xl flex-1 border-t-4 border-primary">
            <div className="flex items-center gap-sm border-b border-surface-variant pb-sm mb-lg">
              <span className="material-symbols-outlined text-primary">schedule</span>
              <h3 className="font-headline-sm text-headline-sm text-on-surface">Add Hours</h3>
            </div>
            <form onSubmit={handleCreateOperatingHour} className="space-y-md">
              <select
                value={hourForm.day_of_week}
                onChange={(event) => setHourForm((current) => ({ ...current, day_of_week: Number(event.target.value) }))}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm appearance-none"
              >
                {dayOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-sm">
                <input
                  type="time"
                  value={hourForm.opens_at}
                  onChange={(event) => setHourForm((current) => ({ ...current, opens_at: event.target.value }))}
                  disabled={hourForm.is_closed}
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm disabled:opacity-50"
                />
                <input
                  type="time"
                  value={hourForm.closes_at}
                  onChange={(event) => setHourForm((current) => ({ ...current, closes_at: event.target.value }))}
                  disabled={hourForm.is_closed}
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm disabled:opacity-50"
                />
              </div>
              <label className="flex items-center gap-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={hourForm.is_closed}
                  onChange={(event) => setHourForm((current) => ({ ...current, is_closed: event.target.checked }))}
                  className="rounded text-primary focus:ring-primary border-outline-variant w-5 h-5"
                />
                <span className="font-body-md text-on-surface-variant">Mark as closed</span>
              </label>
              <button disabled={saving} className="w-full px-lg py-sm rounded-[16px] bg-primary text-on-primary font-body-md font-medium shadow-md hover:scale-[1.02] transition-transform">
                {saving ? 'Adding...' : 'Add Hour'}
              </button>
            </form>
          </section>
        </div>

        {/* Operational Hours Display List */}
        <section className="lg:col-span-12 bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] p-lg lg:p-xl">
          <div className="flex items-center justify-between border-b border-surface-variant pb-sm mb-lg">
            <div className="flex items-center gap-sm">
              <span className="material-symbols-outlined text-primary">event_available</span>
              <h3 className="font-headline-md text-headline-md text-on-surface">Current Operational Hours</h3>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-md">
            {operatingHours.length === 0 ? (
               <p className="text-on-surface-variant font-body-md">No operating hours configured.</p>
            ) : (
              operatingHours.map((hour) => (
                <div key={hour.id} className={`p-md rounded-[16px] border ${hour.is_closed ? 'border-surface-variant bg-surface-container-low opacity-60' : 'border-outline-variant bg-surface'} flex flex-col gap-sm`}>
                  <div className="flex justify-between items-center border-b border-outline-variant/30 pb-xs mb-xs">
                    <span className="font-body-md font-bold text-on-surface">{hour.day_name}</span>
                    <button onClick={() => handleDeleteOperatingHour(hour.id)} className="text-error hover:text-error-container p-xs rounded-full">
                       <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </div>
                  {hour.is_closed ? (
                    <div className="flex items-center justify-center h-[38px] bg-surface-variant rounded-lg">
                      <span className="font-label-caps text-label-caps text-on-surface-variant tracking-widest">CLOSED</span>
                    </div>
                  ) : (
                    <div className="flex justify-center items-center gap-sm font-data-mono text-data-mono text-on-surface">
                      <span className="bg-surface-container-lowest border border-outline-variant rounded-lg px-sm py-xs shadow-sm">{hour.opens_at.slice(0, 5)}</span>
                      <span className="text-on-surface-variant">-</span>
                      <span className="bg-surface-container-lowest border border-outline-variant rounded-lg px-sm py-xs shadow-sm">{hour.closes_at.slice(0, 5)}</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Delivery Zones Layout */}
        <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-lg lg:gap-xl">
           <section className="lg:col-span-4 bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] p-lg lg:p-xl flex-1 border-t-4 border-tertiary">
            <div className="flex items-center gap-sm border-b border-surface-variant pb-sm mb-lg">
              <span className="material-symbols-outlined text-tertiary">map</span>
              <h3 className="font-headline-sm text-headline-sm text-on-surface">Add Delivery Zone</h3>
            </div>
            <form onSubmit={handleCreateZone} className="space-y-md">
              <input
                type="text"
                value={zoneForm.name}
                onChange={(event) => setZoneForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Zone name"
                required
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm"
              />
              <textarea
                value={zoneForm.postal_codes}
                onChange={(event) => setZoneForm((current) => ({ ...current, postal_codes: event.target.value }))}
                placeholder="Postal codes, separated by commas"
                required
                rows={3}
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-md py-sm font-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm resize-none"
              />
              <div className="grid grid-cols-2 gap-sm">
                <div className="space-y-xs">
                  <label className="font-label-caps text-label-caps text-on-surface-variant">Fee ($)</label>
                  <input
                    type="number" min="0" step="0.01"
                    value={zoneForm.delivery_fee}
                    onChange={(event) => setZoneForm((current) => ({ ...current, delivery_fee: event.target.value }))}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-sm py-sm font-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm"
                  />
                </div>
                <div className="space-y-xs">
                  <label className="font-label-caps text-label-caps text-on-surface-variant">Min Order ($)</label>
                  <input
                    type="number" min="0" step="0.01"
                    value={zoneForm.min_order_value}
                    onChange={(event) => setZoneForm((current) => ({ ...current, min_order_value: event.target.value }))}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-sm py-sm font-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm"
                  />
                </div>
              </div>
              <div className="space-y-xs">
                 <label className="font-label-caps text-label-caps text-on-surface-variant">Free Delivery From ($)</label>
                 <input
                  type="number" min="0" step="0.01"
                  value={zoneForm.free_delivery_threshold}
                  onChange={(event) => setZoneForm((current) => ({ ...current, free_delivery_threshold: event.target.value }))}
                  placeholder="Optional"
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-[16px] px-sm py-sm font-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all shadow-sm"
                />
              </div>
              <label className="flex items-center gap-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={zoneForm.is_active}
                  onChange={(event) => setZoneForm((current) => ({ ...current, is_active: event.target.checked }))}
                  className="rounded text-tertiary focus:ring-tertiary border-outline-variant w-5 h-5"
                />
                <span className="font-body-md text-on-surface-variant">Zone is active</span>
              </label>
              <button disabled={saving} className="w-full px-lg py-sm rounded-[16px] bg-tertiary text-on-tertiary font-body-md font-medium shadow-md hover:scale-[1.02] transition-transform">
                {saving ? 'Saving...' : 'Add Zone'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] p-lg lg:p-xl">
             <div className="flex items-center justify-between border-b border-surface-variant pb-sm mb-lg">
              <div className="flex items-center gap-sm">
                <span className="material-symbols-outlined text-tertiary">location_on</span>
                <h3 className="font-headline-md text-headline-md text-on-surface">Configured Zones</h3>
              </div>
            </div>
            <div className="space-y-md">
              {deliveryZones.length === 0 ? (
                 <p className="text-on-surface-variant font-body-md">No delivery zones configured.</p>
              ) : (
                deliveryZones.map((zone) => (
                  <div key={zone.id} className="p-md rounded-[16px] border border-outline-variant bg-surface flex flex-col md:flex-row justify-between items-start md:items-center gap-md">
                    <div className="flex-1">
                      <div className="flex items-center gap-sm mb-xs">
                        <strong className="font-body-lg text-on-surface">{zone.name}</strong>
                        {zone.is_active ? 
                          <span className="px-sm py-[2px] bg-tertiary-fixed text-on-tertiary-fixed text-[10px] uppercase font-bold rounded-full">Active</span> :
                          <span className="px-sm py-[2px] bg-surface-variant text-on-surface-variant text-[10px] uppercase font-bold rounded-full">Inactive</span>
                        }
                      </div>
                      <p className="font-body-sm text-on-surface-variant mb-sm">
                        Fee: <span className="font-data-mono">${zone.delivery_fee}</span> • Min order: <span className="font-data-mono">${zone.min_order_value}</span>
                        {zone.free_delivery_threshold && ` • Free from: $${zone.free_delivery_threshold}`}
                      </p>
                      <p className="font-data-mono text-[12px] text-on-surface-variant bg-surface-container-low p-sm rounded-lg border border-outline-variant/30">
                        {zone.postal_code_list.join(', ')}
                      </p>
                    </div>
                    <button onClick={() => handleDeleteZone(zone.id)} className="text-error border border-error/30 hover:bg-error-container px-md py-sm rounded-lg font-body-sm transition-colors self-end md:self-auto flex items-center gap-xs">
                      <span className="material-symbols-outlined text-[18px]">delete</span> Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
