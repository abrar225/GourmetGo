'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import Symbol from '../../../../components/ui/Symbol';
import { resolveMediaUrl } from '../../../../lib/media';
import { useCartStore } from '../../../../store/useCartStore';
import { useShallow } from 'zustand/shallow';

interface Restaurant {
  id: number;
  name: string;
  description?: string;
  cuisine?: string;
  address?: string;
  average_rating?: number | string | null;
  review_count?: number;
  is_open_now?: boolean;
  logo_image_url?: string;
  cover_image_url?: string;
}

interface MenuItem {
  id: number;
  name: string;
  description?: string;
  price: string | number;
  is_available?: boolean;
  category?: string;
  category_id?: number;
  image_url?: string;
}

function money(value: string | number) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? `Rs. ${numeric.toFixed(2)}` : String(value);
}

function ratingText(value: Restaurant['average_rating']) {
  const rating = Number(value);
  return Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : 'New';
}

function PlaceholderMedia({ icon = 'restaurant' }: { icon?: string }) {
  return (
    <div className="st-placeholder-media">
      <Symbol name={icon} size={42} />
    </div>
  );
}

function RemoteMedia({ src, alt, icon }: { src?: string; alt: string; icon?: string }) {
  const resolvedSrc = resolveMediaUrl(src);
  if (!resolvedSrc) return <PlaceholderMedia icon={icon} />;
  return <Image src={resolvedSrc} alt={alt} width={1200} height={800} />;
}

export default function RestaurantDetailPage() {
  const params = useParams<{ id: string }>();
  // ✅ Granular shallow selector
  const { addItem, toggleCart, items, total_amount, fetchCart } = useCartStore(
    useShallow((s) => ({
      addItem: s.addItem,
      toggleCart: s.toggleCart,
      items: s.items,
      total_amount: s.total_amount,
      fetchCart: s.fetchCart,
    }))
  );
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void fetchCart();
    let alive = true;
    async function loadRestaurant() {
      try {
        setLoading(true);
        setError('');
        const [restaurantResponse, menuResponse] = await Promise.all([
          api.get(`/restaurants/${params.id}/`),
          api.get(`/restaurants/${params.id}/menu/`),
        ]);
        if (!alive) return;
        setRestaurant(restaurantResponse.data);
        setMenuItems(extractResults<MenuItem>(menuResponse.data));
      } catch (loadError) {
        if (alive) setError(getApiErrorMessage(loadError, 'Could not load this restaurant.'));
      } finally {
        if (alive) setLoading(false);
      }
    }
    if (params.id) void loadRestaurant();
    return () => {
      alive = false;
    };
  }, [fetchCart, params.id]);

  const availableItems = menuItems.filter((item) => item.is_available !== false);
  const groupedMenu = useMemo(() => {
    return availableItems.reduce<Record<string, MenuItem[]>>((groups, item) => {
      const category = item.category || 'Menu';
      groups[category] = groups[category] || [];
      groups[category].push(item);
      return groups;
    }, {});
  }, [availableItems]);
  const categories = Object.keys(groupedMenu);
  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="st-page">
      <section className="st-detail-hero">
        <RemoteMedia src={restaurant?.cover_image_url} alt={`${restaurant?.name || 'Restaurant'} cover`} />
        <div className="st-detail-actions">
          <Link href="/" className="st-round-btn" aria-label="Back"><Symbol name="arrow_back" /></Link>
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="st-round-btn" type="button" aria-label="Share"><Symbol name="share" /></button>
            <button className="st-round-btn" type="button" aria-label="Favorite"><Symbol name="favorite_border" /></button>
          </div>
        </div>
      </section>

      <section className="st-info-card">
        <div className="st-logo-overlap">
          <RemoteMedia src={restaurant?.logo_image_url} alt={`${restaurant?.name || 'Restaurant'} logo`} icon="local_dining" />
        </div>
        <h1>{restaurant?.name || (loading ? 'Loading restaurant' : 'Restaurant unavailable')}</h1>
        <p style={{ color: 'var(--st-on-variant)', marginTop: 8 }}>{restaurant?.cuisine || restaurant?.description || 'Live restaurant details'}</p>
        <div className="st-info-meta">
          <span><Symbol name="star" size={16} style={{ color: 'var(--st-primary-container)', verticalAlign: 'middle' }} /> {ratingText(restaurant?.average_rating)}{restaurant?.review_count ? ` (${restaurant.review_count} Reviews)` : ''}</span>
          <span><Symbol name="storefront" size={16} style={{ verticalAlign: 'middle' }} /> {restaurant?.is_open_now ? 'Open now' : 'Availability synced'}</span>
          {restaurant?.address ? <span><Symbol name="location_on" size={16} style={{ verticalAlign: 'middle' }} /> {restaurant.address}</span> : null}
        </div>
      </section>

      <main className="st-menu-shell">
        {error ? <div className="st-auth-error" role="alert">{error}</div> : null}
        <div className="st-tabs">
          <button className="st-tab active" type="button">Menu</button>
          <button className="st-tab" type="button">Reviews</button>
          <button className="st-tab" type="button">Info</button>
        </div>

        <div className="st-filter-row">
          <button className="st-chip primary" type="button">All</button>
          {categories.map((category) => <button className="st-chip" key={category} type="button">{category}</button>)}
        </div>

        {categories.map((category) => (
          <section className="st-section" style={{ marginTop: 0, marginBottom: 64 }} key={category}>
            <h2 style={{ fontSize: 24, marginBottom: 24 }}>{category}</h2>
            <div className="st-menu-grid">
              {groupedMenu[category].map((item) => (
                <article className="st-menu-card" key={item.id}>
                  <div className="st-menu-card-copy">
                    <div>
                      <h3>{item.name}</h3>
                      <p>{item.description || 'No description has been added for this menu item.'}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
                      <span className="st-price">{money(item.price)}</span>
                      <button className="st-add-btn" type="button" onClick={() => void addItem(item.id, 1)} aria-label={`Add ${item.name}`}>
                        <Symbol name="add" />
                      </button>
                    </div>
                  </div>
                  <div className="st-menu-thumb">
                    <RemoteMedia src={item.image_url} alt={item.name} icon="room_service" />
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
        {!loading && categories.length === 0 ? <div className="st-summary-card">This restaurant has no available menu items yet.</div> : null}
      </main>

      {cartCount > 0 ? (
        <div className="st-floating-cart">
          <button className="st-floating-cart-btn" type="button" onClick={toggleCart}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}><span className="st-chip" style={{ background: 'rgba(95,25,0,0.12)' }}>{cartCount}</span>View Cart</span>
            <span>{money(total_amount)}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
