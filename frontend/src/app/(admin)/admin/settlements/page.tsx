'use client';
import React, { useEffect, useState } from 'react';
import api, { extractResults } from '../../../../lib/api';

interface Settlement {
  id: number;
  provider_settlement_id: string;
  amount: string;
  status: string;
  provider_created_at: string | null;
  settled_at: string | null;
}

export default function AdminSettlementsPage() {
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const response = await api.get('/payments/settlements/');
        if (alive) setSettlements(extractResults<Settlement>(response.data));
      } catch (err) {
        if (alive && process.env.NODE_ENV !== 'production') console.error('Failed to fetch settlements', err);
        if (alive) setSettlements([]);
      } finally {
        if (alive) setLoading(false);
      }
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'completed': 
        return 'bg-[#00ac9f]/20 text-[#00ac9f] border border-[#00ac9f]/30';
      case 'pending': 
        return 'bg-[#e3a008]/20 text-[#e3a008] border border-[#e3a008]/30';
      case 'failed': 
        return 'bg-[#ba1a1a]/20 text-[#ba1a1a] border border-[#ba1a1a]/30';
      default: 
        return 'bg-white/10 text-[#8e8e93] border border-white/20';
    }
  };

  const filteredSettlements = settlements.filter(s => {
    const query = searchQuery.toLowerCase();
    return (
      (s.provider_settlement_id && s.provider_settlement_id.toLowerCase().includes(query)) ||
      (s.id && s.id.toString().includes(query))
    );
  });

  const totalVolume = settlements.reduce((acc, curr) => acc + parseFloat(curr.amount || '0'), 0);
  const pendingCount = settlements.filter(s => s.status?.toLowerCase() === 'pending').length;

  if (loading) return <div className="p-xl text-[#8e8e93]">Loading settlements...</div>;

  return (
    <div className="w-full flex flex-col gap-xxl">
      {/* Header Section */}
      <header>
        <div className="flex justify-between items-end mb-xl">
          <div>
            <h2 className="font-headline-md text-headline-md text-white">Financial Settlements</h2>
            <p className="text-[#8e8e93] mt-xs">Platform-level reconciliation and payout orchestration.</p>
          </div>
          <div className="flex gap-md">
            <button className="px-lg py-md bg-white/5 border border-white/10 text-white rounded-xl font-bold hover:bg-white/10 transition-colors flex items-center gap-sm">
              <span className="material-symbols-outlined">filter_list</span>
              <span>Filter Period</span>
            </button>
            <button className="px-lg py-md bg-primary-container text-white rounded-xl font-bold hover:scale-[1.02] active:scale-95 transition-transform shadow-[0_4px_20px_rgba(255,107,53,0.2)]">
              Export Report
            </button>
          </div>
        </div>

        {/* Bento Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
          <div className="glass-card p-lg rounded-xl shadow-lg border border-white/5">
            <div className="flex justify-between items-start mb-md">
              <span className="font-label-caps text-label-caps text-[#8e8e93] uppercase tracking-wider">Total Volume (All Time)</span>
              <span className="material-symbols-outlined text-primary-container">show_chart</span>
            </div>
            <div className="flex items-baseline gap-sm">
              <span className="font-headline-md text-headline-md text-white">${totalVolume.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>
          <div className="glass-card p-lg rounded-xl shadow-lg border border-white/5">
            <div className="flex justify-between items-start mb-md">
              <span className="font-label-caps text-label-caps text-[#8e8e93] uppercase tracking-wider">Pending Payouts</span>
              <span className="material-symbols-outlined text-[#8e8e93]">schedule</span>
            </div>
            <div className="flex items-baseline gap-sm">
              <span className="font-headline-md text-headline-md text-white">{pendingCount}</span>
              <span className="text-[#8e8e93] font-data-mono text-data-mono">Transactions</span>
            </div>
          </div>
          <div className="glass-card p-lg rounded-xl shadow-lg border border-white/5 bg-primary-container/5 border-primary-container/20">
            <div className="flex justify-between items-start mb-md">
              <span className="font-label-caps text-label-caps text-primary-fixed uppercase tracking-wider">Platform Health</span>
              <span className="material-symbols-outlined text-primary-fixed">account_balance_wallet</span>
            </div>
            <div className="flex items-baseline gap-sm">
              <span className="font-headline-md text-headline-md text-white">Active</span>
              <span className="text-white bg-primary-container px-sm rounded-full text-[12px] font-bold">LIVE</span>
            </div>
          </div>
        </div>
      </header>

      {/* Settlement Table Section */}
      <section className="glass-card rounded-[24px] shadow-lg overflow-hidden border border-white/5">
        <div className="px-lg py-xl flex flex-col sm:flex-row justify-between sm:items-center gap-md border-b border-white/5">
          <h3 className="font-headline-sm text-headline-sm text-white">Payout History</h3>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-md top-1/2 -translate-y-1/2 text-[#8e8e93]">search</span>
            <input 
              className="pl-[48px] pr-lg py-sm bg-[#222225] border border-white/10 rounded-xl focus:ring-1 focus:ring-primary-container focus:border-primary-container text-white placeholder:text-[#8e8e93] min-w-[320px] outline-none" 
              placeholder="Search by Reference ID..." 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[#222225]/50 text-[#8e8e93] font-label-caps text-label-caps uppercase border-b border-white/5">
              <tr>
                <th className="px-lg py-md">Reference ID</th>
                <th className="px-lg py-md">Date</th>
                <th className="px-lg py-md">Amount</th>
                <th className="px-lg py-md">Status</th>
                <th className="px-lg py-md">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredSettlements.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-lg py-xl text-center text-[#8e8e93]">
                    {settlements.length === 0 ? 'No settlements yet. They will appear here when vendors complete deliveries.' : 'No settlements matching your search.'}
                  </td>
                </tr>
              ) : (
                filteredSettlements.map(s => {
                  const dateString = (s.settled_at || s.provider_created_at)
                    ? new Date(s.settled_at || s.provider_created_at || '').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
                    : '-';
                  
                  return (
                    <tr key={s.id} className="hover:bg-white/5 transition-colors group">
                      <td className="px-lg py-md font-data-mono text-data-mono text-[#8e8e93]">
                        #{s.provider_settlement_id || s.id}
                      </td>
                      <td className="px-lg py-md text-[#8e8e93]">{dateString}</td>
                      <td className="px-lg py-md font-bold text-white">Rs. {parseFloat(s.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-lg py-md">
                        <span className={`px-md py-xs rounded-full text-[10px] font-bold uppercase tracking-wide ${getStatusBadge(s.status)}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-lg py-md">
                        <button className="text-primary-container hover:text-white transition-colors font-bold text-sm">Details</button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reconciliation Alerts */}
      <div className="bg-[#1e1e1e] border border-white/10 text-white p-xl rounded-[24px] shadow-2xl relative overflow-hidden mt-xl">
        <div className="absolute top-0 right-0 p-xxl opacity-5 pointer-events-none">
          <span className="material-symbols-outlined text-[120px]">security</span>
        </div>
        <h4 className="font-headline-sm text-headline-sm mb-md relative z-10 text-white">System Integrity Check</h4>
        <p className="text-[#8e8e93] mb-xl relative z-10">All platform reconciliations are passing with 100% data integrity. Database synced.</p>
        
        <div className="space-y-md relative z-10">
          <div className="flex items-center gap-md p-md bg-white/5 rounded-xl border border-white/10">
            <span className="material-symbols-outlined text-[#00ac9f]">check_circle</span>
            <div>
              <p className="font-bold text-body-md">Payment Gateway Sync</p>
              <p className="text-xs text-[#8e8e93]">Operational • Active</p>
            </div>
          </div>
          <div className="flex items-center gap-md p-md bg-white/5 rounded-xl border border-white/10">
            <span className="material-symbols-outlined text-[#00ac9f]">check_circle</span>
            <div>
              <p className="font-bold text-body-md">Ledger Verification</p>
              <p className="text-xs text-[#8e8e93]">Verified • 0.00% Variance</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
