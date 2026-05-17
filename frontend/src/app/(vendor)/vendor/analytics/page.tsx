'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api, { extractResults } from '../../../../lib/api';

interface RestaurantRef {
  id: number;
}

interface TopItem {
  name: string;
  quantity: number;
  revenue: string;
}

interface DailyRevenue {
  date: string;
  revenue: string;
  orders: number;
}

interface VendorAnalytics {
  restaurant_id: number;
  restaurant_name: string;
  completed_order_count: number;
  gross_revenue: string;
  average_ticket_size: string;
  top_items: TopItem[];
  daily_revenue: DailyRevenue[];
}

export default function VendorAnalyticsPage() {
  const [timeRange, setTimeRange] = useState('Last 7 Days');
  const [analytics, setAnalytics] = useState<VendorAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchVendorData = useCallback(async () => {
    try {
      const myRes = await api.get('/restaurants/manage/');
      const restaurants = extractResults<RestaurantRef>(myRes.data);
      if (restaurants.length > 0) {
        const id = restaurants[0].id;
        const response = await api.get(`/restaurants/manage/${id}/analytics/`);
        setAnalytics(response.data);
      } else {
        setAnalytics(null);
      }
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error("Failed to load orders for analytics", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchVendorData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchVendorData]);

  if (loading) {
    return <div className="p-xl text-on-surface-variant">Loading analytics...</div>;
  }

  const dailyRevenue = analytics?.daily_revenue ?? [];
  const maxRevenue = Math.max(...dailyRevenue.map((row) => Number(row.revenue)), 1);

  return (
    <>
      {/* Header & Date Picker */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xxl pb-lg border-b border-outline-variant">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface mb-sm">Performance Insights</h2>
          <p className="font-body-md text-body-md text-on-surface-variant">Track your restaurant&apos;s growth and customer engagement.</p>
        </div>
        <div className="flex items-center gap-sm bg-surface-container-lowest px-md py-sm rounded-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] border border-outline-variant">
          <span className="material-symbols-outlined text-on-surface-variant text-[20px]">calendar_today</span>
          <select 
            className="bg-transparent border-none focus:ring-0 text-on-surface font-body-sm text-body-sm cursor-pointer outline-none"
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
          >
            <option>All Time</option>
          </select>
        </div>
      </header>

      {/* KPI Bento Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-lg mb-xxl">
        {/* Total Orders Card */}
        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-wider">Completed Orders</span>
            <span className="material-symbols-outlined text-primary bg-primary-fixed p-sm rounded-full">receipt_long</span>
          </div>
          <div>
            <h3 className="font-headline-md text-headline-md text-on-surface">{analytics?.completed_order_count ?? 0}</h3>
          </div>
        </div>
        {/* Revenue Card */}
        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-wider">Revenue</span>
            <span className="material-symbols-outlined text-tertiary bg-surface-container text-on-surface-variant p-sm rounded-full">payments</span>
          </div>
          <div>
            <h3 className="font-headline-md text-headline-md text-on-surface">Rs. {analytics?.gross_revenue ?? '0.00'}</h3>
          </div>
        </div>
        {/* Average Ticket Size Card */}
        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-md">
            <span className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-wider">Avg Ticket Size</span>
            <span className="material-symbols-outlined text-secondary bg-surface-container-high p-sm rounded-full">local_dining</span>
          </div>
          <div>
            <h3 className="font-headline-md text-headline-md text-on-surface">Rs. {analytics?.average_ticket_size ?? '0.00'}</h3>
          </div>
        </div>
      </section>

      {/* Detailed Charts Area */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
        {/* Revenue Over Time (Spans 2 columns on large screens) */}
        <div className="lg:col-span-2 bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col h-[400px]">
          <div className="flex justify-between items-center mb-lg">
            <h3 className="font-headline-sm text-headline-sm text-on-surface">Revenue Trend</h3>
            <button className="text-primary hover:text-primary-container transition-colors p-sm">
              <span className="material-symbols-outlined">more_horiz</span>
            </button>
          </div>
          {/* Abstract visual representation of a chart using divs */}
          <div className="flex-1 flex items-end justify-between gap-sm relative w-full h-full pt-xl">
            {/* Y-axis labels */}
            <div className="absolute left-0 top-0 bottom-0 flex flex-col justify-between text-on-surface-variant font-data-mono text-data-mono h-full py-sm pr-sm border-r border-outline-variant/30">
              <span>High</span>
              <span>Med</span>
              <span>Low</span>
              <span>0</span>
            </div>
            {/* Bars */}
            <div className="flex-1 flex items-end justify-around h-full pl-lg relative z-10">
              {dailyRevenue.length === 0 ? (
                <div className="w-full h-full flex items-center justify-center text-on-surface-variant">No completed order revenue yet.</div>
              ) : dailyRevenue.map((row) => {
                const revenue = Number(row.revenue);
                const height = Math.max((revenue / maxRevenue) * 100, 6);
                return (
                <div key={row.date} className={`w-[10%] ${height > 70 ? 'bg-primary shadow-[0_0_15px_rgba(171,53,0,0.3)]' : 'bg-surface-variant'} rounded-t-sm hover:bg-primary-container transition-colors group relative cursor-pointer`} style={{height: `${height}%`}}>
                  <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-inverse-surface text-inverse-on-surface font-body-sm text-body-sm px-sm py-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20">Rs. {row.revenue}</div>
                </div>
                );
              })}
            </div>
          </div>
          {/* X-axis labels */}
          <div className="flex justify-around items-center pt-sm mt-sm border-t border-outline-variant/30 text-on-surface-variant font-data-mono text-data-mono pl-lg">
            {dailyRevenue.length === 0 ? <span>No data</span> : dailyRevenue.map((row) => <span key={row.date}>{new Date(row.date).toLocaleDateString(undefined, { weekday: 'short' })}</span>)}
          </div>
        </div>

        {/* Top Selling Items */}
        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col h-[400px]">
          <h3 className="font-headline-sm text-headline-sm text-on-surface mb-lg">Top Selling Items</h3>
          <ul className="flex flex-col gap-md overflow-y-auto pr-sm">
            {!analytics || analytics.top_items.length === 0 ? (
              <p className="text-on-surface-variant font-body-sm">No items sold yet.</p>
            ) : (
              analytics.top_items.map((item) => (
                <li key={item.name} className="flex items-center justify-between group">
                  <div className="flex items-center gap-md">
                    <div className="w-12 h-12 rounded-lg bg-surface-variant flex-shrink-0 flex items-center justify-center text-on-surface-variant">
                      <span className="material-symbols-outlined">restaurant_menu</span>
                    </div>
                    <div>
                      <p className="font-body-md text-body-md font-bold text-on-surface group-hover:text-primary transition-colors cursor-pointer">{item.name}</p>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">{item.quantity} sold</p>
                    </div>
                  </div>
                  <span className="font-data-mono text-data-mono font-bold text-on-surface">Rs. {item.revenue}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </section>
    </>
  );
}
