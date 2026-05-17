'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api, { riderApi, getApiErrorMessage } from '../../../lib/api';
import { openRealtimeSocket } from '../../../lib/realtime';
import { useAuthStore } from '../../../store/useAuthStore';
import LiveTrackingMap from '../../../components/ui/LiveTrackingMap';

interface DashboardStats {
  todays_earnings: number;
  total_earnings: number;
  completed_deliveries: number;
  active_time_hours: number;
  average_rating: number;
}

interface RiderProfileResponse {
  is_available?: boolean;
}

interface RiderJob {
  id: number;
  order_id: number;
  status: string;
  restaurant_name?: string;
  delivery_address_text?: string;
  earning_amount?: number | string | null;
  restaurant_latitude?: number;
  restaurant_longitude?: number;
  customer_latitude?: number;
  customer_longitude?: number;
  rider_latitude?: number;
  rider_longitude?: number;
}

export default function RiderDashboard() {
  // ✅ Granular selector
  const user = useAuthStore((state) => state.user);
  const [jobs, setJobs] = useState<RiderJob[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(false);

  const fetchRiderData = useCallback(async (silent = false) => {
    try {
      const [profileRes, jobsData, statsData] = await Promise.all([
        api.get<RiderProfileResponse>('/delivery/me/'),
        riderApi.getDeliveries<RiderJob>(),
        riderApi.getDashboardStats(),
      ]);
      setJobs(jobsData);
      setStats(statsData);
      setIsOnline(Boolean(profileRes.data.is_available));
      if (!silent) setError('');
    } catch (requestError) {
      if (!silent) setError(getApiErrorMessage(requestError, 'Failed to load rider data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const bootstrapTimer = setTimeout(() => {
      void fetchRiderData();
    }, 0);
    return () => clearTimeout(bootstrapTimer);
  }, [fetchRiderData]);

  useEffect(() => {
    const closeSocket = openRealtimeSocket({
      path: '/ws/realtime/me/',
      onMessage: (payload) => {
        if (payload.scope === 'order') void fetchRiderData(true);
      },
    });
    return closeSocket;
  }, [fetchRiderData]);

  const updateJobStatus = async (jobId: number, nextStatus: string) => {
    setProcessingId(jobId);
    try {
      await api.post(`/delivery/assignments/${jobId}/status/`, { status: nextStatus });
      await fetchRiderData(true);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to update delivery status.'));
    } finally {
      setProcessingId(null);
    }
  };

  const activeJob = jobs.find((job) => ['accepted', 'picked_up'].includes(job.status));
  const incomingRequests = jobs.filter((job) => job.status === 'assigned');

  if (loading) return <div className="p-xl text-center font-body-md">Loading Dashboard...</div>;

  return (
    <div className="flex flex-col gap-xl">
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-lg">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">Good afternoon, {user?.first_name || 'Rider'}</h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-sm">You are currently in a high demand zone.</p>
        </div>
        <div className="flex items-center gap-md bg-surface-container-lowest p-sm rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.08)] border border-outline-variant/20">
          <span className="font-body-sm text-body-sm font-medium text-on-surface-variant px-md">Offline</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={isOnline}
              onChange={() => setIsOnline(!isOnline)}
            />
            <div className="w-14 h-7 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-tertiary-container"></div>
          </label>
          <span className="font-body-sm text-body-sm font-bold text-tertiary px-md">Online</span>
        </div>
      </header>

      {error && <div className="bg-error-container text-on-error-container p-md rounded-lg font-body-sm" role="alert">{error}</div>}

      {/* KPI Bento Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-lg mb-xxl">
        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <div className="p-sm bg-primary-container/10 rounded-full text-primary-container">
              <span className="material-symbols-outlined">payments</span>
            </div>
            <span className="font-label-caps text-label-caps bg-tertiary-container/10 text-tertiary-container px-sm py-xs rounded-full flex items-center gap-xs">
              <span className="material-symbols-outlined text-[14px]">trending_up</span> 12%
            </span>
          </div>
          <div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-xs">Today&apos;s Earnings</p>
            <p className="font-headline-md text-headline-md text-on-surface">${stats?.todays_earnings.toFixed(2) || '0.00'}</p>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <div className="p-sm bg-secondary-container rounded-full text-secondary">
              <span className="material-symbols-outlined">check_circle</span>
            </div>
          </div>
          <div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-xs">Completed Deliveries</p>
            <p className="font-headline-md text-headline-md text-on-surface">{stats?.completed_deliveries || 0}</p>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <div className="p-sm bg-surface-variant rounded-full text-on-surface-variant">
              <span className="material-symbols-outlined">schedule</span>
            </div>
          </div>
          <div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-xs">Active Time</p>
            <p className="font-headline-md text-headline-md text-on-surface">{stats?.active_time_hours || '0'}h</p>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <div className="p-sm bg-[#FFD700]/10 rounded-full text-[#FFD700]">
              <span className="material-symbols-outlined fill">star</span>
            </div>
          </div>
          <div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-xs">Customer Rating</p>
            <p className="font-headline-md text-headline-md text-on-surface">{stats?.average_rating ? stats.average_rating.toFixed(2) : 'New'}</p>
          </div>
        </div>
      </section>

      {/* Main Dashboard Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-xl">
        <section className="lg:col-span-2 flex flex-col gap-md">
          <h3 className="font-headline-sm text-headline-sm text-on-surface flex items-center gap-sm">
            <span className="material-symbols-outlined text-primary-container">local_shipping</span>
            Active Delivery
          </h3>
          
          {activeJob ? (
            <div className="bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] overflow-hidden flex flex-col">
              <LiveTrackingMap
                riderCoords={
                  activeJob.rider_latitude != null && activeJob.rider_longitude != null
                    ? { latitude: activeJob.rider_latitude, longitude: activeJob.rider_longitude }
                    : null
                }
                restaurantCoords={
                  activeJob.restaurant_latitude != null && activeJob.restaurant_longitude != null
                    ? { latitude: activeJob.restaurant_latitude, longitude: activeJob.restaurant_longitude }
                    : null
                }
                customerCoords={
                  activeJob.customer_latitude != null && activeJob.customer_longitude != null
                    ? { latitude: activeJob.customer_latitude, longitude: activeJob.customer_longitude }
                    : null
                }
                restaurantName={activeJob.restaurant_name}
                customerAddress={activeJob.delivery_address_text}
                className="w-full"
              />
              <div className="p-lg">
                <div className="flex justify-between items-start mb-lg border-b border-outline-variant/30 pb-md">
                  <div>
                    <span className="bg-primary-container text-on-primary font-label-caps text-label-caps px-sm py-xs rounded-full mb-sm inline-block">
                      {activeJob.status === 'accepted' ? 'Picking Up' : 'Delivering'}
                    </span>
                    <h4 className="font-body-lg text-body-lg font-bold text-on-surface">{activeJob.restaurant_name}</h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">Order #{activeJob.order_id}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-headline-sm text-headline-sm text-on-surface">${Number(activeJob.earning_amount || 0).toFixed(2)}</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">Est. Payout</p>
                  </div>
                </div>
                <div className="relative pl-xl mb-xl">
                  <div className="absolute left-[11px] top-2 bottom-2 w-[2px] bg-outline-variant"></div>
                  <div className="relative mb-lg">
                    <div className="absolute -left-xl top-1 w-6 h-6 rounded-full bg-primary-container text-on-primary flex items-center justify-center border-4 border-surface-container-lowest">
                      <div className="w-2 h-2 bg-white rounded-full"></div>
                    </div>
                    <p className="font-body-sm text-body-sm font-bold text-on-surface">Pickup</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">{activeJob.restaurant_name}</p>
                  </div>
                  <div className="relative">
                    <div className="absolute -left-xl top-1 w-6 h-6 rounded-full bg-surface-variant text-on-surface-variant flex items-center justify-center border-4 border-surface-container-lowest">
                      <span className="material-symbols-outlined text-[14px]">location_on</span>
                    </div>
                    <p className="font-body-sm text-body-sm font-bold text-on-surface">Drop-off</p>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">{activeJob.delivery_address_text}</p>
                  </div>
                </div>
                <div className="flex gap-md mt-md">
                  {activeJob.status === 'accepted' ? (
                    <button
                      onClick={() => updateJobStatus(activeJob.id, 'picked_up')}
                      disabled={processingId === activeJob.id}
                      className="flex-1 bg-primary-container text-on-primary font-body-md font-medium py-md rounded-xl hover:scale-[1.02] active:scale-95 transition-all shadow-md flex items-center justify-center gap-sm"
                    >
                      <span className="material-symbols-outlined">check</span>
                      Confirm Pickup
                    </button>
                  ) : (
                    <button
                      onClick={() => updateJobStatus(activeJob.id, 'delivered')}
                      disabled={processingId === activeJob.id}
                      className="flex-1 bg-primary-container text-on-primary font-body-md font-medium py-md rounded-xl hover:scale-[1.02] active:scale-95 transition-all shadow-md flex items-center justify-center gap-sm"
                    >
                      <span className="material-symbols-outlined">check_circle</span>
                      Mark as Delivered
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-surface-container-lowest/50 rounded-[24px] p-xl border border-dashed border-outline-variant flex flex-col items-center justify-center min-h-[300px]">
              <span className="material-symbols-outlined text-4xl text-on-surface-variant mb-md">local_shipping</span>
              <p className="font-body-lg text-body-lg text-on-surface font-medium">No active delivery</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-sm">Go online to receive new requests.</p>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-xl">
          <section>
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-md">Incoming Requests</h3>
            <div className="flex flex-col gap-md">
              {incomingRequests.length > 0 ? (
                incomingRequests.map((req) => (
                  <div key={req.id} className="bg-surface-container-lowest rounded-2xl p-md shadow-[0_4px_20px_rgba(0,0,0,0.08)] border border-primary-container/20">
                    <div className="flex justify-between items-start mb-sm">
                      <div>
                        <h4 className="font-body-md text-body-md font-bold text-on-surface">{req.restaurant_name}</h4>
                        <p className="font-body-sm text-body-sm text-on-surface-variant">Order #{req.order_id}</p>
                      </div>
                      <p className="font-body-lg text-body-lg font-bold text-on-surface">${Number(req.earning_amount || 0).toFixed(2)}</p>
                    </div>
                    <div className="flex gap-sm mt-md">
                      <button
                        onClick={() => updateJobStatus(req.id, 'cancelled')}
                        disabled={processingId === req.id}
                        className="flex-1 bg-surface-variant text-on-surface font-body-sm font-medium py-sm rounded-lg hover:bg-outline-variant transition-colors"
                      >
                        Decline
                      </button>
                      <button
                        onClick={() => updateJobStatus(req.id, 'accepted')}
                        disabled={processingId === req.id}
                        className="flex-1 bg-primary-container text-on-primary font-body-sm font-medium py-sm rounded-lg shadow-sm hover:scale-[1.02] active:scale-95 transition-all"
                      >
                        Accept
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="bg-surface-container-lowest/50 rounded-2xl p-md border border-dashed border-outline-variant flex items-center justify-center min-h-[100px]">
                  <p className="font-body-sm text-body-sm text-on-surface-variant text-center">Waiting for orders...</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
