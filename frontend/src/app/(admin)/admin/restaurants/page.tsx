'use client';
import axios from 'axios';
import React, { useCallback, useEffect, useState } from 'react';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import AdminActionDialog from '../AdminActionDialog';

interface Restaurant {
  id: number;
  name: string;
  owner_name: string;
  owner_email: string;
  address: string;
  cuisine: string;
  is_active: boolean;
  created_at: string;
}

export default function AdminRestaurantsPage() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [actionRestaurant, setActionRestaurant] = useState<Restaurant | null>(null);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [processingAction, setProcessingAction] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const fetchRestaurants = useCallback(async () => {
    try {
      const response = await api.get('/restaurants/admin/all/');
      setRestaurants(extractResults<Restaurant>(response.data));
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to fetch restaurants'));
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRestaurants();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRestaurants]);

  const filteredRestaurants = restaurants.filter(r => {
    let matchesFilter = true;
    if (filter === 'active') matchesFilter = r.is_active;
    if (filter === 'inactive') matchesFilter = !r.is_active;

    const searchLower = searchQuery.toLowerCase();
    const matchesSearch = 
      r.name.toLowerCase().includes(searchLower) ||
      (r.owner_name && r.owner_name.toLowerCase().includes(searchLower)) ||
      (r.cuisine && r.cuisine.toLowerCase().includes(searchLower));

    return matchesFilter && matchesSearch;
  });

  const handleRestaurantAction = async (restaurant: Restaurant, action: 'activate' | 'deactivate' | 'delete') => {
    setProcessingId(restaurant.id);
    setProcessingAction(action);
    setActionError('');
    setActionNotice('');
    setError('');
    try {
      const response = await api.post(`/restaurants/admin/${restaurant.id}/action/`, { action });
      setRestaurants((current) => {
        if (action === 'delete' && response.status === 204) {
          return current.filter((item) => item.id !== restaurant.id);
        }
        return current.map((item) => (item.id === restaurant.id ? response.data : item));
      });
      if (action === 'delete' && response.status !== 204) {
        setActionRestaurant(response.data);
        setActionNotice(response.data?.detail || 'The restaurant has protected order history, so it was suspended instead of permanently deleted.');
        return;
      }
      setActionRestaurant(null);
      setError('');
    } catch (err) {
      const canFallbackToSuspend =
        action === 'delete' &&
        axios.isAxiosError(err) &&
        [404, 405, 409, 500].includes(err.response?.status || 0);

      if (canFallbackToSuspend) {
        try {
          const response = await api.patch(`/restaurants/manage/${restaurant.id}/`, { is_active: false });
          setRestaurants((current) => current.map((item) => (item.id === restaurant.id ? response.data : item)));
          setActionRestaurant(response.data);
          setActionNotice('Permanent delete was not available for this restaurant, so it was suspended instead.');
          return;
        } catch (fallbackErr) {
          setActionError(getApiErrorMessage(fallbackErr, 'Could not suspend this restaurant after delete failed.'));
          return;
        }
      }

      setActionError(getApiErrorMessage(err, `Could not ${action === 'delete' ? 'delete' : action === 'activate' ? 'reactivate' : 'suspend'} this restaurant.`));
    } finally {
      setProcessingId(null);
      setProcessingAction('');
    }
  };

  if (loading) return <div className="p-xl text-[#8e8e93]">Loading restaurants...</div>;

  return (
    <div className="w-full flex flex-col h-full">
      {/* Sticky Header Area */}
      <header className="sticky top-0 z-30 bg-[#1C1C2E]/90 backdrop-blur-md pb-xl border-b border-white/5 flex flex-col md:flex-row md:items-center justify-between gap-lg">
        <div>
          <h1 className="font-display-lg text-display-lg text-white">Restaurant Partners</h1>
          <p className="font-body-md text-body-md text-[#8e8e93] mt-xs">Manage and monitor directory listings</p>
        </div>
        <div className="flex flex-col md:flex-row items-center gap-md w-full md:w-auto">
          {/* Filters */}
          <div className="flex gap-2">
            {['all', 'active', 'inactive'].map(f => (
              <button
                key={f}
                className={`px-md py-xs rounded-full font-label-caps text-label-caps tracking-wider transition-colors ${
                  filter === f 
                    ? 'bg-primary-container text-white' 
                    : 'bg-[#222225] text-[#8e8e93] hover:text-white border border-white/5'
                }`}
                onClick={() => setFilter(f)}
              >
                {f.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <div className="relative w-full md:w-[320px]">
            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#8e8e93]">search</span>
            <input 
              className="w-full bg-[#222225] border border-white/10 focus:border-primary-container focus:ring-1 focus:ring-primary-container rounded-xl py-3 pl-12 pr-4 font-body-sm text-body-sm text-white placeholder:text-[#8e8e93] outline-none transition-all shadow-sm" 
              placeholder="Search by name, cuisine, or owner..." 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          
          {/* CTA */}
          <button className="bg-primary-container text-white font-body-md text-body-md font-medium px-lg py-3 rounded-xl hover:scale-[1.02] active:scale-95 transition-transform shadow-[0_4px_20px_rgba(255,107,53,0.2)] flex items-center gap-sm flex-shrink-0">
            <span className="material-symbols-outlined">add</span>
            New Partner
          </button>
        </div>
      </header>

      {/* Directory Grid Area */}
      <div className="flex-1 py-xl w-full">
        {error ? (
          <div className="mb-md p-md bg-error/10 border border-error/20 text-error rounded-xl">
            {error}
          </div>
        ) : null}

        {filteredRestaurants.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-xxxl text-center">
            <span className="material-symbols-outlined text-[64px] text-[#8e8e93] opacity-50 mb-md">storefront</span>
            <h3 className="text-white font-headline-sm mb-xs">No restaurants found</h3>
            <p className="text-[#8e8e93] font-body-md">Register a restaurant owner or adjust your search filters to see restaurants here.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter">
            {filteredRestaurants.map(restaurant => (
              <div key={restaurant.id} className="glass-card rounded-[24px] overflow-hidden flex flex-col group border border-white/5 hover:border-white/10 transition-colors">
                <div className="h-48 w-full relative overflow-hidden bg-[#222225] flex items-center justify-center">
                  {/* Placeholder for restaurant image. Assuming we don't have one in DB, rendering a nice placeholder */}
                  <div className="absolute inset-0 bg-gradient-to-br from-primary-container/20 to-transparent z-0 group-hover:scale-105 transition-transform duration-500"></div>
                  <span className="material-symbols-outlined text-[64px] text-white/20 z-10">restaurant</span>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1C1C2E]/80 to-transparent z-10"></div>
                  <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end z-20">
                    <span className="bg-primary-container/20 border border-primary-container/30 text-primary-fixed font-label-caps text-label-caps px-3 py-1 rounded-full uppercase tracking-wider shadow-sm backdrop-blur-md">
                      {restaurant.cuisine || 'Various'}
                    </span>
                  </div>
                </div>

                <div className="p-lg flex flex-col flex-1 gap-md">
                  <div>
                    <h2 className="font-headline-sm text-headline-sm text-white mb-xs truncate" title={restaurant.name}>{restaurant.name}</h2>
                    <div className="flex items-start gap-sm text-[#8e8e93] font-body-sm text-body-sm">
                      <span className="material-symbols-outlined text-[18px] mt-[2px] shrink-0">location_on</span>
                      <span className="line-clamp-2">{restaurant.address || 'No address provided'}</span>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-sm py-md border-y border-white/5 mt-auto">
                    <div>
                      <span className="font-label-caps text-label-caps text-[#8e8e93] block mb-1">Owner</span>
                      <span className="font-body-md text-body-md text-white truncate block" title={restaurant.owner_name || restaurant.owner_email}>
                        {restaurant.owner_name || restaurant.owner_email || 'Unassigned'}
                      </span>
                    </div>
                    <div>
                      <span className="font-label-caps text-label-caps text-[#8e8e93] block mb-1">Status</span>
                      <div className="flex items-center gap-xs">
                        <div className={`w-2 h-2 rounded-full ${restaurant.is_active ? 'bg-[#00ac9f] shadow-[0_0_8px_rgba(0,172,159,0.6)]' : 'bg-error'}`}></div>
                        <span className="font-body-sm text-body-sm text-white font-medium">{restaurant.is_active ? 'Active' : 'Inactive'}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex gap-sm">
                    <button className="flex-1 bg-white/5 text-white font-body-sm text-body-sm py-2 rounded-xl hover:bg-white/10 transition-colors border border-white/5 text-center">Manage</button>
                    <button
                      type="button"
                      className="w-10 flex items-center justify-center bg-white/5 text-white py-2 rounded-xl hover:bg-white/10 transition-colors border border-white/5"
                      onClick={() => {
                        setActionRestaurant(restaurant);
                        setActionError('');
                        setActionNotice('');
                      }}
                      aria-label={`Open actions for ${restaurant.name}`}
                    >
                      <span className="material-symbols-outlined">more_horiz</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {actionRestaurant ? (
        <AdminActionDialog
          title={`${actionRestaurant.name} actions`}
          description="Suspending immediately hides the restaurant from customers. Delete is attempted only when no protected order history depends on it."
          error={actionError}
          notice={actionNotice}
          processingLabel={processingId === actionRestaurant.id ? `${processingAction === 'delete' ? 'Deleting' : processingAction === 'activate' ? 'Reactivating' : 'Suspending'} restaurant...` : ''}
          onClose={() => {
            setActionRestaurant(null);
            setActionError('');
            setActionNotice('');
          }}
          actions={[
            actionRestaurant.is_active
              ? {
                  label: 'Discard restaurant',
                  description: 'Deactivate this listing so customers cannot browse or order from it.',
                  icon: 'storefront_off',
                  tone: 'danger',
                  disabled: processingId === actionRestaurant.id,
                  onClick: () => void handleRestaurantAction(actionRestaurant, 'deactivate'),
                }
              : {
                  label: 'Reactivate restaurant',
                  description: 'Make this listing visible again to customers.',
                  icon: 'check_circle',
                  tone: 'success',
                  disabled: processingId === actionRestaurant.id,
                  onClick: () => void handleRestaurantAction(actionRestaurant, 'activate'),
                },
            {
              label: 'Delete restaurant permanently',
              description: 'Try to remove the listing. If order history blocks deletion, it will be suspended instead.',
              icon: 'delete',
              tone: 'danger',
              confirmLabel: 'Click again to permanently delete',
              disabled: processingId === actionRestaurant.id,
              onClick: () => void handleRestaurantAction(actionRestaurant, 'delete'),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
