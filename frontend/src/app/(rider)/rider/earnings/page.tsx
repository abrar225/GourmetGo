'use client';

import React, { useEffect, useState } from 'react';
import { riderApi, getApiErrorMessage } from '../../../../lib/api';

interface EarningPoint {
  date: string;
  amount: number;
}

interface EarningStats {
  total_earnings?: number;
  completed_deliveries?: number;
  active_time_hours?: number;
}

export default function EarningsPage() {
  const [graphData, setGraphData] = useState<EarningPoint[]>([]);
  const [stats, setStats] = useState<EarningStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchEarningsData = async () => {
    try {
      setLoading(true);
      const [graph, dashboardStats] = await Promise.all([
        riderApi.getEarningsGraph(),
        riderApi.getDashboardStats()
      ]);
      setGraphData(graph);
      setStats(dashboardStats);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load earnings data'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchEarningsData();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  if (loading) return <div className="p-xl text-center">Loading Earnings...</div>;

  return (
    <div className="flex flex-col">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-xxl gap-md">
        <div>
          <h1 className="font-display-lg text-display-lg text-on-surface mb-xs">Earnings</h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant">Track your delivery payouts and performance.</p>
        </div>
        <div className="flex gap-md">
          <button className="px-lg py-sm rounded-[16px] bg-transparent border border-secondary text-secondary hover:bg-surface-container-low transition-colors font-body-md text-body-md">
            Export PDF
          </button>
        </div>
      </div>

      {error && <div className="bg-error-container text-on-error-container p-md rounded-lg mb-lg" role="alert">{error}</div>}

      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
        {/* Top KPI Card */}
        <div className="lg:col-span-12 bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col md:flex-row justify-between items-start md:items-center gap-lg">
          <div className="flex flex-col">
            <span className="font-label-caps text-label-caps text-on-surface-variant mb-xs">OVERALL</span>
            <div className="flex items-baseline gap-sm">
              <span className="font-display-lg text-display-lg text-primary">${stats?.total_earnings?.toFixed(2) || '0.00'}</span>
            </div>
          </div>
          <div className="flex gap-lg w-full md:w-auto">
            <div className="flex flex-col border-l border-surface-variant pl-md">
              <span className="font-label-caps text-label-caps text-on-surface-variant mb-xs">DELIVERIES</span>
              <span className="font-headline-md text-headline-md text-on-surface">{stats?.completed_deliveries || 0}</span>
            </div>
            <div className="flex flex-col border-l border-surface-variant pl-md">
              <span className="font-label-caps text-label-caps text-on-surface-variant mb-xs">ACTIVE HOURS</span>
              <span className="font-headline-md text-headline-md text-on-surface">{stats?.active_time_hours || 0}</span>
            </div>
          </div>
        </div>

        {/* Chart Card */}
        <div className="lg:col-span-8 bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col min-h-[400px]">
          <div className="flex justify-between items-center mb-xl">
            <h3 className="font-headline-sm text-headline-sm text-on-surface">Daily Earnings</h3>
          </div>
          
          <div className="flex-1 flex items-end gap-sm md:gap-md pt-lg relative">
            <div className="absolute w-full h-px bg-surface-variant bottom-[20%]"></div>
            <div className="absolute w-full h-px bg-surface-variant bottom-[40%]"></div>
            <div className="absolute w-full h-px bg-surface-variant bottom-[60%]"></div>
            <div className="absolute w-full h-px bg-surface-variant bottom-[80%]"></div>
            
            {graphData.map((day, idx) => {
              const maxAmount = Math.max(...graphData.map(d => d.amount), 1);
              const heightPercentage = Math.max((day.amount / maxAmount) * 100, 5); // min 5% height
              const isToday = idx === graphData.length - 1;
              const dateObj = new Date(day.date);
              const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
              
              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-sm z-10 group">
                  <div 
                    className={`w-full max-w-[48px] rounded-t-lg transition-colors relative shadow-sm ${isToday ? 'bg-primary' : 'bg-primary-fixed-dim group-hover:bg-primary'}`}
                    style={{ height: `${heightPercentage}%` }}
                  >
                    <div className={`${isToday ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} absolute -top-10 left-1/2 -translate-x-1/2 bg-inverse-surface text-inverse-on-surface font-data-mono text-data-mono px-2 py-1 rounded shadow-lg transition-opacity whitespace-nowrap`}>
                      ${day.amount.toFixed(2)}
                    </div>
                  </div>
                  <span className={`font-label-caps text-label-caps ${isToday ? 'text-on-surface font-bold' : 'text-on-surface-variant'}`}>{dayName}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Breakdown Card */}
        <div className="lg:col-span-4 flex flex-col gap-gutter">
          <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex-1">
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-lg">Breakdown</h3>
            <div className="flex flex-col gap-md">
              <div className="flex justify-between items-center pb-md border-b border-surface-variant">
                <div className="flex items-center gap-sm">
                  <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                    <span className="material-symbols-outlined text-[18px]">route</span>
                  </div>
                  <span className="font-body-md text-body-md text-on-surface">Base Fare</span>
                </div>
                <span className="font-data-mono text-data-mono text-on-surface font-medium">${stats?.total_earnings?.toFixed(2) || '0.00'}</span>
              </div>
              <div className="flex justify-between items-center pb-md border-b border-surface-variant">
                <div className="flex items-center gap-sm">
                  <div className="w-8 h-8 rounded-full bg-tertiary-fixed-dim bg-opacity-20 flex items-center justify-center text-tertiary">
                    <span className="material-symbols-outlined text-[18px]">volunteer_activism</span>
                  </div>
                  <span className="font-body-md text-body-md text-on-surface">Customer Tips</span>
                </div>
                <span className="font-data-mono text-data-mono text-on-surface font-medium">$0.00</span>
              </div>
              <div className="flex justify-between items-center pt-sm">
                <span className="font-body-md text-body-md text-on-surface font-bold">Total Earnings</span>
                <span className="font-data-mono text-data-mono text-primary font-bold text-[18px]">${stats?.total_earnings?.toFixed(2) || '0.00'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
