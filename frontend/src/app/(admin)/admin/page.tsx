'use client';
import React, { useEffect, useState } from 'react';
import api from '../../../lib/api';

interface OpsSnapshot {
  generated_at: string;
  total_users: number;
  active_users_24h?: number;
  total_restaurants: number;
  open_restaurants?: number;
  total_orders_24h: number;
  total_revenue_24h: number;
  active_deliveries: number;
  pending_settlements_count?: number;
  pending_settlements_amount?: number;
}

interface OpsAlert {
  severity: 'WARNING' | 'CRITICAL' | 'INFO';
  title: string;
  message: string;
  timestamp: string;
}

export default function AdminDashboard() {
  const [metrics, setMetrics] = useState<OpsSnapshot | null>(null);
  const [alerts, setAlerts] = useState<OpsAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const rootUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '');

  useEffect(() => {
    let alive = true;
    const fetchAdminData = async () => {
      try {
        const [metricsRes, alertsRes] = await Promise.all([
          api.get(`${rootUrl}/ops/metrics/`),
          api.get(`${rootUrl}/ops/alerts/`)
        ]);
        if (!alive) return;
        setMetrics(metricsRes.data);
        setAlerts(alertsRes.data.alerts || []);
      } catch (err) {
        if (alive && process.env.NODE_ENV !== 'production') console.error("Failed to fetch admin ops data", err);
      } finally {
        if (alive) setLoading(false);
      }
    };
    
    fetchAdminData();
    const interval = setInterval(() => { void fetchAdminData(); }, 30000);
    return () => { alive = false; clearInterval(interval); };
  }, [rootUrl]);

  if (loading || !metrics) {
    return <div className="p-xxl text-[#8e8e93]">Loading Admin Telemetry...</div>;
  }

  return (
    <div className="w-full h-full">
      <header className="mb-xxl flex justify-between items-end border-b border-white/5 pb-md">
        <div>
          <h2 className="font-headline-md text-headline-md text-white mb-xs">Platform Overview</h2>
          <p className="font-body-md text-body-md text-[#8e8e93]">
            Live system metrics and operational health. Generated at: {new Date(metrics.generated_at).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-md">
          <button className="bg-[#222225] border border-white/10 text-white px-md py-sm rounded-full font-body-sm text-body-sm hover:bg-white/5 transition-colors flex items-center gap-xs">
            <span className="material-symbols-outlined text-[18px]">calendar_today</span>
            Today
          </button>
          <button className="bg-primary-container text-white px-lg py-sm rounded-full font-body-sm text-body-sm hover:scale-105 transition-transform shadow-lg shadow-primary-container/20">
            Generate Report
          </button>
        </div>
      </header>

      {/* KPI Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter mb-xxl">
        {/* Card 1 */}
        <div className="glass-card rounded-[24px] p-lg flex flex-col justify-between h-[160px] relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary-container/10 rounded-full blur-2xl -mr-10 -mt-10 transition-all group-hover:bg-primary-container/20"></div>
          <div className="flex justify-between items-start z-10">
            <p className="font-body-sm text-body-sm text-[#8e8e93]">Registered Users</p>
            <span className="material-symbols-outlined text-[#8e8e93]">group</span>
          </div>
          <div className="z-10">
            <h3 className="font-headline-md text-headline-md text-white">
              {metrics.total_users?.toLocaleString() || 0}
            </h3>
            {metrics.active_users_24h !== undefined && (
              <div className="flex items-center gap-xs mt-xs text-tertiary-container">
                <span className="material-symbols-outlined text-[16px]">trending_up</span>
                <span className="font-data-mono text-data-mono">+{metrics.active_users_24h} (24h)</span>
              </div>
            )}
          </div>
        </div>

        {/* Card 2 */}
        <div className="glass-card rounded-[24px] p-lg flex flex-col justify-between h-[160px] relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -mr-10 -mt-10 transition-all group-hover:bg-white/10"></div>
          <div className="flex justify-between items-start z-10">
            <p className="font-body-sm text-body-sm text-[#8e8e93]">Active Restaurants</p>
            <span className="material-symbols-outlined text-[#8e8e93]">storefront</span>
          </div>
          <div className="z-10">
            <h3 className="font-headline-md text-headline-md text-white">
              {metrics.total_restaurants?.toLocaleString() || 0}
            </h3>
            <div className="flex items-center gap-xs mt-xs text-tertiary-container">
              <span className="material-symbols-outlined text-[16px]">trending_up</span>
              <span className="font-data-mono text-data-mono">{metrics.open_restaurants || 0} open now</span>
            </div>
          </div>
        </div>

        {/* Card 3 */}
        <div className="glass-card rounded-[24px] p-lg flex flex-col justify-between h-[160px] relative overflow-hidden group bg-primary-container/5 border-primary-container/20">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary-container/20 rounded-full blur-2xl -mr-10 -mt-10 transition-all group-hover:bg-primary-container/30"></div>
          <div className="flex justify-between items-start z-10">
            <p className="font-body-sm text-body-sm text-primary-fixed">Platform Revenue (24h)</p>
            <span className="material-symbols-outlined text-primary-fixed">account_balance_wallet</span>
          </div>
          <div className="z-10">
            <h3 className="font-headline-md text-headline-md text-white">
              ${parseFloat(metrics.total_revenue_24h?.toString() || '0').toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </h3>
          </div>
        </div>

        {/* Card 4 */}
        <div className="glass-card rounded-[24px] p-lg flex flex-col justify-between h-[160px] relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -mr-10 -mt-10 transition-all group-hover:bg-white/10"></div>
          <div className="flex justify-between items-start z-10">
            <p className="font-body-sm text-body-sm text-[#8e8e93]">Ongoing Deliveries</p>
            <span className="material-symbols-outlined text-[#8e8e93]">two_wheeler</span>
          </div>
          <div className="z-10">
            <h3 className="font-headline-md text-headline-md text-white">
              {metrics.active_deliveries?.toLocaleString() || 0}
            </h3>
            <div className="flex items-center gap-xs mt-xs text-[#8e8e93]">
              <span className="material-symbols-outlined text-[16px]">sync</span>
              <span className="font-data-mono text-data-mono">Live updates</span>
            </div>
          </div>
        </div>
      </div>

      {/* Lower Section Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter">
        {/* Main Chart Area */}
        <div className="lg:col-span-2 glass-card rounded-[24px] p-lg flex flex-col">
          <div className="flex justify-between items-center mb-xl">
            <h3 className="font-headline-sm text-headline-sm text-white">System Activity</h3>
            <select className="bg-transparent border border-white/10 text-white rounded-full px-md py-xs font-body-sm text-body-sm focus:ring-primary-container focus:border-primary-container outline-none">
              <option className="bg-[#222225]" value="24h">Last 24 Hours</option>
              <option className="bg-[#222225]" value="7d">Last 7 Days</option>
            </select>
          </div>
          
          <div className="flex-1 relative min-h-[300px] w-full flex flex-col justify-between">
            <div className="flex justify-between items-center bg-[#222225]/50 p-md rounded-xl mb-md border border-white/5">
              <span className="font-body-md text-white">Orders Processed (24h)</span>
              <strong className="font-headline-sm text-primary-container">{metrics.total_orders_24h || 0}</strong>
            </div>
            
            {metrics.pending_settlements_count !== undefined && (
              <div className="flex justify-between items-center bg-[#222225]/50 p-md rounded-xl border border-white/5">
                <span className="font-body-md text-white">Pending Financial Settlements</span>
                <strong className="font-headline-sm text-[#e3a008]">
                  {metrics.pending_settlements_count} (${metrics.pending_settlements_amount})
                </strong>
              </div>
            )}

            <div className="mt-auto relative w-full h-[150px] flex items-end">
              <div className="w-full h-full absolute inset-0 flex flex-col justify-between py-md pointer-events-none opacity-20">
                <div className="border-t border-white/20 w-full"></div>
                <div className="border-t border-white/20 w-full"></div>
                <div className="border-t border-white/20 w-full"></div>
                <div className="border-t border-white/20 w-full"></div>
              </div>
              <svg className="w-full h-[80%] z-10" preserveAspectRatio="none" viewBox="0 0 100 40">
                <defs>
                  <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#ff6b35" stopOpacity="0.3"></stop>
                    <stop offset="100%" stopColor="#ff6b35" stopOpacity="0"></stop>
                  </linearGradient>
                </defs>
                <path d="M0 40 L0 25 C10 20, 20 35, 30 20 C40 5, 50 25, 60 15 C70 5, 80 30, 90 10 L100 15 L100 40 Z" fill="url(#chartGradient)"></path>
                <path d="M0 25 C10 20, 20 35, 30 20 C40 5, 50 25, 60 15 C70 5, 80 30, 90 10 L100 15" fill="none" stroke="#ff6b35" strokeWidth="0.5"></path>
              </svg>
            </div>
            <div className="flex justify-between mt-sm text-[#8e8e93] font-data-mono text-data-mono px-md">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>Now</span>
            </div>
          </div>
        </div>

        {/* System Alerts */}
        <div className="lg:col-span-1 glass-card rounded-[24px] p-lg flex flex-col">
          <div className="flex justify-between items-center mb-xl">
            <h3 className="font-headline-sm text-headline-sm text-white">System Alerts</h3>
            {alerts.length > 0 && (
              <span className="bg-error/20 text-error px-sm py-[2px] rounded-full font-label-caps text-label-caps">
                {alerts.length} Alert{alerts.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
          
          <div className="space-y-md flex-1 overflow-y-auto pr-2 custom-scrollbar">
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center opacity-70">
                <span className="material-symbols-outlined text-[#00ac9f] text-[48px] mb-md">check_circle</span>
                <p className="text-white font-body-md">All systems operational</p>
                <p className="text-[#8e8e93] font-body-sm mt-xs">No active alerts in the last 24h.</p>
              </div>
            ) : (
              alerts.map((alert, idx) => {
                const isCritical = alert.severity === 'CRITICAL';
                const isWarning = alert.severity === 'WARNING';
                
                let bgColor = 'bg-white/5';
                let borderColor = 'border-white/5';
                let iconColor = 'text-[#8e8e93]';
                let icon = 'info';

                if (isCritical) {
                  bgColor = 'bg-error/10';
                  borderColor = 'border-error/20';
                  iconColor = 'text-error';
                  icon = 'warning';
                } else if (isWarning) {
                  bgColor = 'bg-[#e3a008]/10';
                  borderColor = 'border-[#e3a008]/20';
                  iconColor = 'text-[#e3a008]';
                  icon = 'schedule';
                }

                return (
                  <div key={idx} className={`p-md rounded-xl ${bgColor} border ${borderColor} flex gap-md items-start`}>
                    <span className={`material-symbols-outlined ${iconColor} mt-xs`}>{icon}</span>
                    <div>
                      <p className="font-body-md text-body-md text-white font-medium">{alert.title}</p>
                      <p className={`font-body-sm text-body-sm mt-[2px] ${isCritical ? 'text-error/80' : isWarning ? 'text-[#e3a008]/80' : 'text-[#8e8e93]'}`}>
                        {alert.message}
                      </p>
                      <p className="font-data-mono text-data-mono text-[#8e8e93] mt-sm text-[12px]">
                        {new Date(alert.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          
          <button className="w-full mt-xl py-sm text-center font-body-sm text-body-sm text-primary-container hover:text-white transition-colors border-t border-white/5 pt-md">
            View All Logs
          </button>
        </div>
      </div>
    </div>
  );
}
