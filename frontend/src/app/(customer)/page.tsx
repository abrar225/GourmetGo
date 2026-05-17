'use client';

import Link from 'next/link';
import Image from 'next/image';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import api, { extractResults, getApiErrorMessage } from '../../lib/api';
import { storeGoogleLoginFailure } from '../../lib/googleLoginFailure';
import { resolveMediaUrl } from '../../lib/media';
import Symbol from '../../components/ui/Symbol';
import LocationSelector from '../../components/ui/LocationSelector';
import SearchInput from '../../components/ui/SearchInput';
import VegNonVegToggle from '../../components/ui/VegNonVegToggle';
import FilterModal from '../../components/ui/FilterModal';
import { useCartStore } from '../../store/useCartStore';
import { useLocationStore } from '../../store/useLocationStore';
import { useFilterStore } from '../../store/useFilterStore';
import { useSearchStore } from '../../store/useSearchStore';
import { useShallow } from 'zustand/shallow';

interface NamedOption {
  id?: number;
  name: string;
  slug?: string;
}

interface Restaurant {
  id: number;
  name: string;
  description?: string;
  cuisine?: string;
  address?: string;
  average_rating?: number | string | null;
  review_count?: number;
  is_open_now?: boolean;
  cuisine_tags?: NamedOption[];
  distance_km?: number;
  is_veg?: boolean;
  is_non_veg?: boolean;
  is_pure_veg?: boolean;
  logo_image_url?: string;
  cover_image_url?: string;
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

export default function CustomerHome() {
  const { items, toggleCart, fetchCart } = useCartStore(
    useShallow((s) => ({ items: s.items, toggleCart: s.toggleCart, fetchCart: s.fetchCart }))
  );

  const { coords, requestLocation } = useLocationStore();
  const { foodPreference, sortBy, cuisineTags, minRating, openNow } = useFilterStore();
  const { query, setIsSearching } = useSearchStore();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [categories, setCategories] = useState<NamedOption[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [searchTrigger, setSearchTrigger] = useState(0);

  const fetchRestaurants = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const params = new URLSearchParams();

      if (coords && coords.latitude !== 0 && coords.longitude !== 0) {
        params.set('lat', coords.latitude.toString());
        params.set('lng', coords.longitude.toString());
        params.set('radius_km', '15');
      }

      if (query) {
        params.set('q', query);
      }

      if (cuisineTags.length > 0) {
        params.set('cuisine_tag', cuisineTags.join(','));
      }

      if (openNow) {
        params.set('open_now', 'true');
      }

      if (minRating > 0) {
        params.set('min_rating', minRating.toString());
      }

      if (foodPreference && foodPreference !== 'all') {
        params.set('food_preference', foodPreference);
      }

      const response = await api.get(`/restaurants/?${params.toString()}`);
      let results = extractResults<Restaurant>(response.data);

      if (sortBy === 'rating') {
        results = [...results].sort((a, b) => Number(b.average_rating || 0) - Number(a.average_rating || 0));
      } else if (sortBy === 'distance' && results.some((r) => r.distance_km)) {
        results = [...results].sort((a, b) => (a.distance_km || 999) - (b.distance_km || 999));
      }

      setRestaurants(results);
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, 'Could not load restaurants.'));
    } finally {
      setLoading(false);
      setIsSearching(false);
    }
  }, [coords, query, cuisineTags, minRating, openNow, foodPreference, sortBy, setIsSearching]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const providerError = params.get('error_description') || params.get('error');
    if (providerError) {
      storeGoogleLoginFailure(providerError);
      window.location.replace('/login?notice=google-login-failed');
      return;
    }

    void fetchCart();
    
    // Auto-request location if not granted or no coords
    if (!coords || (coords.latitude === 0 && coords.longitude === 0)) {
      requestLocation();
    }
  }, [coords, fetchCart, requestLocation]);

  useEffect(() => {
    let alive = true;
    
    async function loadCategories() {
      try {
        const [categoriesResponse, tagsResponse] = await Promise.all([
          api.get('/restaurants/categories/').catch(() => ({ data: [] })),
          api.get('/restaurants/cuisine-tags/').catch(() => ({ data: [] })),
        ]);
        if (!alive) return;
        const categoryResults = extractResults<NamedOption>(categoriesResponse.data);
        const tagResults = extractResults<NamedOption>(tagsResponse.data);
        setCategories([...categoryResults, ...tagResults]);
      } catch (e) {
        if (process.env.NODE_ENV !== 'production') console.error('Failed to load categories', e);
      }
    }
    
    void loadCategories();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    if (alive) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchRestaurants();
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coords, searchTrigger, foodPreference, sortBy, cuisineTags, minRating, openNow]);

  const handleSearch = useCallback(() => {
    setSearchTrigger((prev) => prev + 1);
  }, []);

  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const featured = restaurants[0];
  const trending = useMemo(
    () => [...restaurants].sort((a, b) => Number(b.average_rating || 0) - Number(a.average_rating || 0)).slice(0, 4),
    [restaurants],
  );

  return (
    <>
      <header className="st-mobile-topbar">
        <LocationSelector variant="header" onLocationChange={() => setSearchTrigger((prev) => prev + 1)} />
        <button className="st-cart-pill" onClick={toggleCart} type="button" aria-label="Open cart" title="Cart">
          <Symbol name="shopping_bag" /> {cartCount}
        </button>
      </header>

      <div className="st-mobile-search">
        <SearchInput 
          onSearch={handleSearch} 
          placeholder="Search restaurants, cuisines, food..."
          onFilterClick={() => setFilterModalOpen(true)}
        />
        <div style={{ marginTop: 12 }}>
          <VegNonVegToggle />
        </div>
      </div>

      <main className="st-main">
        <div className="st-top-row" style={{ display: 'flex', gap: '1.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="st-location" style={{ flex: '0 1 auto', minWidth: 0 }}>
            <LocationSelector variant="header" onLocationChange={() => setSearchTrigger((prev) => prev + 1)} />
          </div>
          
          <div style={{ flex: '1 1 300px', maxWidth: '500px' }}>
            <SearchInput 
              onSearch={handleSearch} 
              placeholder="Search restaurants, cuisines, food..."
              onFilterClick={() => setFilterModalOpen(true)}
            />
          </div>

          <div style={{ flex: '0 0 auto' }}>
            <VegNonVegToggle />
          </div>

          <button className="st-cart-pill" onClick={toggleCart} type="button" aria-label="Open cart" title="Cart" style={{ flex: '0 0 auto' }}>
            <Symbol name="shopping_bag" /> Cart • {cartCount}
          </button>
        </div>

        {error ? <div className="st-auth-error" role="alert">{error}</div> : null}

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 80 }}>
            <div className="st-spinner" style={{ width: 48, height: 48 }} />
            <p style={{ marginTop: 16, color: 'var(--st-on-surface-variant)' }}>
              {coords ? 'Finding the best restaurants near you...' : 'Accessing your location...'}
            </p>
          </div>
        ) : (
          <>
            <section className="st-hero-banner">
              <RemoteMedia src={featured?.cover_image_url} alt={`${featured?.name || 'Featured'} cover`} icon="restaurant" />
              <div className="st-hero-copy">
                <span className="st-chip primary">{featured?.is_open_now ? 'Open Now' : 'Discover'}</span>
                <h1>{featured ? featured.name : 'No restaurants found'}</h1>
                <p>{featured?.description || featured?.cuisine || 'Enter your location to find restaurants near you.'}</p>
                {featured ? (
                  <Link href={`/restaurant/${featured.id}`} className="st-primary-btn" style={{ marginTop: 24, width: 'fit-content' }}>
                    View Menu
                  </Link>
                ) : (
                  <button 
                    onClick={() => requestLocation()} 
                    className="st-primary-btn" 
                    style={{ marginTop: 24, width: 'fit-content' }}
                  >
                    Enable Location
                  </button>
                )}
              </div>
            </section>

            <section className="st-section">
              <div className="st-category-row">
                {categories.length > 0 ? categories.map((category) => (
                  <button 
                    className="st-category" 
                    key={`${category.id || category.slug || category.name}`} 
                    type="button" 
                    aria-label={`Browse ${category.name}`}
                    onClick={() => {
                      useFilterStore.getState().toggleCuisineTag(category.name);
                      setSearchTrigger((prev) => prev + 1);
                    }}
                  >
                    <div className="st-category-img"><PlaceholderMedia icon="local_dining" /></div>
                    <span>{category.name}</span>
                  </button>
                )) : (
                  <span className="st-label">No categories available.</span>
                )}
              </div>
            </section>

            {trending.length > 0 && (
              <section className="st-section">
                <div className="st-section-head">
                  <h2>Trending Today</h2>
                  <a className="st-link-btn" href="#restaurants">View All</a>
                </div>
                <div className="st-trending-grid">
                  {trending.map((restaurant) => (
                    <Link href={`/restaurant/${restaurant.id}`} className="st-image-card" key={restaurant.id}>
                      <RemoteMedia src={restaurant.cover_image_url} alt={`${restaurant.name} cover`} icon="restaurant" />
                      <div className="st-image-card-content">
                        <h3>{restaurant.name}</h3>
                        <div className="st-meta">
                          <Symbol name="star" size={15} style={{ color: 'var(--st-primary-container)' }} />
                          {ratingText(restaurant.average_rating)}
                          <span>•</span>
                          {restaurant.cuisine || 'Restaurant'}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <div id="restaurants" className="st-content-grid st-section">
              <section>
                <div className="st-section-head">
                  <h2>
                    {coords ? 'Nearby Restaurants' : 'All Restaurants'}
                    {query && ` - "${query}"`}
                  </h2>
                  <button 
                    className="st-link-btn" 
                    type="button" 
                    aria-label="Filter restaurants"
                    onClick={() => setFilterModalOpen(true)}
                  >
                    <Symbol name="filter_list" />
                  </button>
                </div>
                <div className="st-restaurant-list">
                  {restaurants.length > 0 ? restaurants.map((restaurant) => (
                    <Link href={`/restaurant/${restaurant.id}`} className="st-restaurant-card" key={restaurant.id}>
                      <div className="st-restaurant-media">
                        <RemoteMedia src={restaurant.cover_image_url} alt={`${restaurant.name} cover`} icon="restaurant" />
                        {restaurant.is_open_now ? (
                          <span className="st-chip" style={{ position: 'absolute', top: 16, left: 16 }}>
                            <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--st-primary-container)' }} />
                            Open Now
                          </span>
                        ) : null}
                        <span className="st-round-btn" style={{ position: 'absolute', top: 16, right: 16 }} aria-label="Favorite">
                          <Symbol name="favorite" />
                        </span>
                      </div>
                      <div className="st-restaurant-card-content">
                        <div className="st-card-title-row">
                          <h3 style={{ fontSize: 24 }}>{restaurant.name}</h3>
                          <span className="st-rating-badge">
                            <Symbol name="star" size={15} />
                            {ratingText(restaurant.average_rating)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                          {restaurant.is_pure_veg && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#22c55e', fontSize: 12, fontWeight: 600 }}>
                              <Symbol name="fiber_manual_record" size={14} /> Pure Veg
                            </span>
                          )}
                          {!restaurant.is_pure_veg && restaurant.is_veg && foodPreference !== 'non_veg' && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#22c55e', fontSize: 12, fontWeight: 600 }}>
                              <Symbol name="fiber_manual_record" size={14} /> Veg Options
                            </span>
                          )}
                          {restaurant.is_non_veg && foodPreference !== 'veg' && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#ef4444', fontSize: 12, fontWeight: 600 }}>
                              <Symbol name="fiber_manual_record" size={14} /> Non-Veg
                            </span>
                          )}
                        </div>
                        <p style={{ color: 'var(--st-on-variant)', marginTop: 8 }}>
                          {restaurant.cuisine || restaurant.address || 'Restaurant'}
                          {restaurant.distance_km != null && ` • ${restaurant.distance_km.toFixed(1)} km`}
                        </p>
                        {restaurant.cuisine_tags?.length ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 18 }}>
                            {restaurant.cuisine_tags.slice(0, 3).map((tag) => (
                              <span className="st-chip ghost" key={tag.id || tag.name}>{tag.name}</span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </Link>
                  )) : (
                    <div className="st-summary-card" style={{ textAlign: 'center', padding: 40 }}>
                      <p>No restaurants found.</p>
                      <p style={{ fontSize: 14, color: 'var(--st-on-variant)', marginTop: 8 }}>
                        Try changing your location or filters.
                      </p>
                      <button 
                        onClick={() => {
                          useFilterStore.getState().resetFilters();
                          setSearchTrigger((prev) => prev + 1);
                        }}
                        style={{
                          marginTop: 16,
                          padding: '10px 24px',
                          borderRadius: 20,
                          border: '1px solid var(--st-primary)',
                          background: 'transparent',
                          color: 'var(--st-primary)',
                          cursor: 'pointer',
                        }}
                      >
                        Clear Filters
                      </button>
                    </div>
                  )}
                </div>
              </section>

              <aside className="st-collection-stack">
                <h2 style={{ fontSize: 24 }}>Curated Collections</h2>
                {categories.slice(0, 2).map((category) => (
                  <a className="st-image-card" style={{ aspectRatio: 'auto', height: 160 }} key={category.id || category.name}>
                    <PlaceholderMedia icon="local_offer" />
                    <div className="st-image-card-content">
                      <h3>{category.name}</h3>
                      <div className="st-meta">Explore now</div>
                    </div>
                  </a>
                ))}
              </aside>
            </div>
          </>
        )}
      </main>

      <FilterModal 
        isOpen={filterModalOpen} 
        onClose={() => setFilterModalOpen(false)} 
        categories={categories}
      />
    </>
  );
}