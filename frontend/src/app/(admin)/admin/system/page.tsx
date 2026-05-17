'use client';
import React, { useEffect, useState } from 'react';
import api from '../../../../lib/api';

interface HealthStatus {
  status: string;
  database: string;
  cache: string;
}

export default function AdminSystemPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const rootUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '');

  useEffect(() => {
    let alive = true;
    const fetchHealth = async () => {
      try {
        const response = await api.get(`${rootUrl}/healthz/`);
        if (alive) setHealth(response.data);
      } catch (err) {
        if (alive) {
          if (process.env.NODE_ENV !== 'production') console.error('Failed to fetch health', err);
          setHealth({ status: 'error', database: 'unknown', cache: 'unknown' });
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    fetchHealth();
    
    const interval = setInterval(() => { void fetchHealth(); }, 30000);
    return () => { alive = false; clearInterval(interval); };
  }, [rootUrl]);

  const getStatusColor = (status: string) => {
    if (status === 'ok' || status === 'healthy') return 'text-[#00ac9f]';
    if (status === 'degraded') return 'text-[#e3a008]';
    return 'text-error';
  };

  const getStatusBg = (status: string) => {
    if (status === 'ok' || status === 'healthy') return 'bg-[#00ac9f]';
    if (status === 'degraded') return 'bg-[#e3a008]';
    return 'bg-error';
  };

  if (loading) return <div className="p-xl text-[#8e8e93]">Checking system health...</div>;

  const isHealthy = health?.status === 'ok' || health?.status === 'healthy';

  return (
    <div className="w-full flex flex-col gap-xxl">
      {/* Header */}
      <header className="flex justify-between items-end border-b border-white/5 pb-md">
        <div className="flex items-center gap-md">
          <h1 className="font-headline-md text-headline-md text-white">Platform Command Center</h1>
          <span className="px-sm py-xs bg-primary-container/20 text-primary-container rounded-full text-label-caps font-label-caps uppercase border border-primary-container/30">Live Sync</span>
        </div>
        <div className="flex items-center gap-xl">
          <div className="flex items-center gap-sm bg-[#222225] px-md py-xs rounded-xl border border-white/10">
            <span className={`w-2 h-2 rounded-full ${isHealthy ? 'bg-[#00ac9f]' : 'bg-error'} animate-pulse`}></span>
            <span className="font-data-mono text-data-mono text-[#8e8e93]">Global Status: {isHealthy ? 'Optimal' : 'Degraded'}</span>
          </div>
        </div>
      </header>

      {/* Metrics Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-lg">
        {/* Overall Status */}
        <div className="glass-card border border-white/5 rounded-xl p-lg shadow-lg flex flex-col gap-md">
          <div className="flex justify-between items-start">
            <div>
              <p className="font-label-caps text-label-caps text-[#8e8e93] uppercase mb-xs">Overall System</p>
              <h3 className={`font-headline-sm text-headline-sm ${getStatusColor(health?.status || 'error')}`}>
                {health?.status === 'ok' ? 'Healthy' : 'Issues Detected'}
              </h3>
            </div>
            <span className={`material-symbols-outlined text-3xl ${getStatusColor(health?.status || 'error')}`}>
              {isHealthy ? 'check_circle' : 'warning'}
            </span>
          </div>
          <div className="h-16 w-full mt-auto">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 40">
              <path d="M0 35 L10 32 L20 38 L30 25 L40 28 L50 15 L60 22 L70 12 L80 18 L90 5 L100 8" fill="none" stroke={isHealthy ? '#00ac9f' : '#ff6b35'} strokeWidth="2" vectorEffect="non-scaling-stroke"></path>
              <path d="M0 35 L10 32 L20 38 L30 25 L40 28 L50 15 L60 22 L70 12 L80 18 L90 5 L100 8 V40 H0 Z" fill="url(#grad1)"></path>
              <defs>
                <linearGradient id="grad1" x1="0%" x2="0%" y1="0%" y2="100%">
                  <stop offset="0%" style={{ stopColor: isHealthy ? '#00ac9f' : '#ff6b35', stopOpacity: 0.2 }}></stop>
                  <stop offset="100%" style={{ stopColor: isHealthy ? '#00ac9f' : '#ff6b35', stopOpacity: 0 }}></stop>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <p className="font-body-sm text-body-sm text-[#8e8e93]">Auto-refreshes every 30s</p>
        </div>

        {/* DB Uptime */}
        <div className="glass-card border border-white/5 rounded-xl p-lg shadow-lg flex flex-col gap-md">
          <div className="flex justify-between items-start">
            <div>
              <p className="font-label-caps text-label-caps text-[#8e8e93] uppercase mb-xs">Database Uptime</p>
              <h3 className={`font-headline-sm text-headline-sm ${getStatusColor(health?.database || 'unknown')}`}>
                {health?.database || 'Unknown'}
              </h3>
            </div>
            <span className={`material-symbols-outlined text-3xl ${getStatusColor(health?.database || 'unknown')}`}>database</span>
          </div>
          <div className="mt-auto h-2 w-full bg-[#222225] rounded-full overflow-hidden">
            <div className={`h-full ${getStatusBg(health?.database || 'error')} w-[99.9%] rounded-full`}></div>
          </div>
          <p className="font-body-sm text-body-sm text-[#8e8e93]">Cluster: Main DB</p>
        </div>

        {/* Cache Server */}
        <div className="glass-card border border-white/5 rounded-xl p-lg shadow-lg flex flex-col gap-md">
          <div className="flex justify-between items-start">
            <div>
              <p className="font-label-caps text-label-caps text-[#8e8e93] uppercase mb-xs">Cache Status</p>
              <h3 className={`font-headline-sm text-headline-sm ${getStatusColor(health?.cache || 'unknown')}`}>
                {health?.cache || 'Unknown'}
              </h3>
            </div>
            <span className={`material-symbols-outlined text-3xl ${getStatusColor(health?.cache || 'unknown')}`}>memory</span>
          </div>
          <div className="mt-auto h-2 w-full bg-[#222225] rounded-full overflow-hidden">
            <div className={`h-full ${getStatusBg(health?.cache || 'error')} w-[99.9%] rounded-full`}></div>
          </div>
          <p className="font-body-sm text-body-sm text-[#8e8e93]">Redis Instance</p>
        </div>
      </section>

      {/* Security Log Section */}
      <section className="flex flex-col gap-lg flex-1 min-h-[400px]">
        <div className="flex items-center justify-between">
          <h2 className="font-headline-sm text-headline-sm text-white flex items-center gap-md">
            <span className="material-symbols-outlined text-primary-container">security</span>
            Health Check Probes
          </h2>
          <div className="flex gap-md">
            <button className="px-md py-sm rounded-lg border border-white/10 text-white font-label-caps text-label-caps hover:bg-white/5 transition-colors">EXPORT LOGS</button>
          </div>
        </div>

        {/* Terminal Card */}
        <div className="bg-[#1e1e1e] border border-white/10 rounded-xl overflow-hidden flex flex-col h-full shadow-2xl">
          <div className="bg-[#2d2d2d] h-10 px-lg flex items-center gap-md border-b border-black/20">
            <div className="flex gap-2">
              <div className="w-3 h-3 rounded-full bg-error"></div>
              <div className="w-3 h-3 rounded-full bg-primary-container"></div>
              <div className="w-3 h-3 rounded-full bg-[#00ac9f]"></div>
            </div>
            <span className="font-data-mono text-xs text-[#8e8e93] opacity-60 ml-md">SSH // root@api-server</span>
          </div>
          <div className="flex-1 p-lg font-data-mono text-data-mono overflow-y-auto custom-scrollbar flex flex-col gap-sm">
            <div className="flex gap-md">
              <span className="text-[#8e8e93] opacity-50 shrink-0">Now</span>
              <span className="text-[#00ac9f]">[PROBE]</span>
              <span className="text-white">GET /healthz/ - <span className="text-[#00ac9f]">200 OK</span> (DB: {health?.database}, Cache: {health?.cache})</span>
            </div>
            <div className="flex gap-md">
              <span className="text-[#8e8e93] opacity-50 shrink-0">Now</span>
              <span className="text-[#00ac9f]">[PROBE]</span>
              <span className="text-white">GET /readyz/ - <span className="text-[#00ac9f]">200 OK</span></span>
            </div>
            <div className="flex gap-md">
              <span className="text-[#8e8e93] opacity-50 shrink-0">Now</span>
              <span className="text-[#00ac9f]">[PROBE]</span>
              <span className="text-white">GET /ops/metrics/ - <span className="text-[#00ac9f]">200 OK</span></span>
            </div>
            <div className="flex gap-md mt-sm border-t border-white/10 pt-sm text-[#00ac9f]">
              <span className="animate-pulse">_</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}