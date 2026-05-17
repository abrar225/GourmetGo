'use client';

import React, { useEffect, useState } from 'react';
import { riderApi, getApiErrorMessage } from '../../../../lib/api';

interface DeliveryJob {
  id: number;
  order_id: number;
  status: string;
  restaurant_name?: string;
  delivery_address_text?: string;
  earning_amount?: number | string | null;
  distance_to_customer_km?: number | null;
}

export default function DeliveriesPage() {
  const [jobs, setJobs] = useState<DeliveryJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'upcoming' | 'active' | 'completed'>('active');

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const data = await riderApi.getDeliveries<DeliveryJob>();
      setJobs(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load deliveries'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchJobs();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const upcoming = jobs.filter(j => j.status === 'assigned');
  const active = jobs.filter(j => ['accepted', 'picked_up'].includes(j.status));
  const completed = jobs.filter(j => j.status === 'delivered');

  const displayedJobs = filter === 'upcoming' ? upcoming : filter === 'active' ? active : completed;

  if (loading) return <div className="p-xl text-center">Loading Deliveries...</div>;

  return (
    <div className="flex flex-col">
      {/* Header */}
      <header className="mb-xxl flex flex-col md:flex-row md:items-end justify-between gap-lg">
        <div>
          <h2 className="font-display-lg-mobile md:font-display-lg text-display-lg-mobile md:text-display-lg text-on-surface mb-xs">Active Deliveries</h2>
          <p className="font-body-lg text-body-lg text-on-surface-variant">Manage your current and upcoming routes.</p>
        </div>
        <div className="flex items-center gap-md bg-surface-container-lowest p-sm rounded-button shadow-tier1">
          <span className="w-3 h-3 rounded-full bg-tertiary"></span>
          <span className="font-body-md text-body-md text-on-surface">Online &amp; Receiving</span>
        </div>
      </header>

      {/* Segmented Control */}
      <div className="mb-xxl inline-flex bg-surface-container-low p-sm rounded-button w-full md:w-auto overflow-x-auto no-scrollbar">
        <button 
          onClick={() => setFilter('upcoming')}
          className={`px-lg py-sm rounded-button font-body-md text-body-md whitespace-nowrap transition-colors ${filter === 'upcoming' ? 'bg-surface shadow-tier1 font-bold text-primary' : 'font-medium text-on-surface-variant hover:text-on-surface'}`}
        >
          Upcoming ({upcoming.length})
        </button>
        <button 
          onClick={() => setFilter('active')}
          className={`px-lg py-sm rounded-button font-body-md text-body-md whitespace-nowrap transition-colors ${filter === 'active' ? 'bg-surface shadow-tier1 font-bold text-primary' : 'font-medium text-on-surface-variant hover:text-on-surface'}`}
        >
          Active ({active.length})
        </button>
        <button 
          onClick={() => setFilter('completed')}
          className={`px-lg py-sm rounded-button font-body-md text-body-md whitespace-nowrap transition-colors ${filter === 'completed' ? 'bg-surface shadow-tier1 font-bold text-primary' : 'font-medium text-on-surface-variant hover:text-on-surface'}`}
        >
          Completed ({completed.length})
        </button>
      </div>

      {error && <div className="bg-error-container text-on-error-container p-md rounded-lg mb-lg" role="alert">{error}</div>}

      {/* Deliveries Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter">
        {displayedJobs.length > 0 ? displayedJobs.map(job => (
          <article key={job.id} className={`bg-surface-container-lowest rounded-card p-lg shadow-tier1 flex flex-col gap-lg border-t-4 ${job.status === 'delivered' ? 'border-tertiary' : 'border-primary'}`}>
            <div className="flex justify-between items-start">
              <div className="flex gap-md items-center">
                <div className="w-12 h-12 rounded-full bg-primary-container flex items-center justify-center text-on-primary-container">
                  <span className="material-symbols-outlined icon-fill">two_wheeler</span>
                </div>
                <div>
                  <span className={`font-label-caps text-label-caps uppercase block mb-xs ${job.status === 'delivered' ? 'text-tertiary' : 'text-primary'}`}>
                    {job.status.replace('_', ' ')}
                  </span>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface">{job.restaurant_name}</h3>
                </div>
              </div>
              <span className="font-data-mono text-data-mono text-on-surface-variant bg-surface-container-high px-sm py-xs rounded-md">#{job.order_id}</span>
            </div>
            <div className="grid grid-cols-2 gap-md py-md border-y border-surface-container-high">
              <div>
                <span className="font-body-sm text-body-sm text-on-surface-variant block mb-xs">Pickup</span>
                <p className="font-body-md text-body-md text-on-surface truncate">{job.restaurant_name}</p>
              </div>
              <div>
                <span className="font-body-sm text-body-sm text-on-surface-variant block mb-xs">Dropoff</span>
                <p className="font-body-md text-body-md text-on-surface truncate">{job.delivery_address_text}</p>
              </div>
            </div>
            <div className="flex items-center justify-between mt-auto pt-xs">
              <div className="flex items-center gap-lg">
                <div className="flex flex-col">
                  <span className="font-body-sm text-body-sm text-on-surface-variant">Est. Payout</span>
                  <span className="font-headline-sm text-headline-sm text-primary">${Number(job.earning_amount || 0).toFixed(2)}</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-body-sm text-body-sm text-on-surface-variant">Distance</span>
                  <span className="font-body-lg text-body-lg text-on-surface">{(job.distance_to_customer_km || 0).toFixed(1)} km</span>
                </div>
              </div>
              <button className="bg-secondary text-on-secondary px-lg py-md rounded-button font-body-md text-body-md hover:scale-[1.02] transition-transform flex items-center gap-sm">
                View Details
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </div>
          </article>
        )) : (
          <div className="col-span-1 xl:col-span-2 bg-surface-container-lowest/50 rounded-card p-xl border border-dashed border-outline-variant flex flex-col items-center justify-center min-h-[200px]">
             <p className="font-body-lg text-on-surface-variant">No {filter} deliveries found.</p>
          </div>
        )}
      </div>
    </div>
  );
}
