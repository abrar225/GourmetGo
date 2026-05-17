'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api, { extractResults } from '../../../../lib/api';

interface RestaurantRef {
  id: number;
}

interface LedgerRow {
  id: string;
  date: string;
  amount: string;
  status: string;
  reference: string;
}

interface FinancialSummary {
  platform_fee_rate: string;
  platform_fee_amount: string;
  payout_balance: string;
  pending_earnings: string;
  completed_orders_count: number;
  pending_orders_count: number;
  ledger: LedgerRow[];
}

export default function VendorFinancialPage() {
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchVendorData = useCallback(async () => {
    try {
      const myRes = await api.get('/restaurants/manage/');
      const restaurants = extractResults<RestaurantRef>(myRes.data);
      if (restaurants.length > 0) {
        const id = restaurants[0].id;
        const response = await api.get(`/restaurants/manage/${id}/financial-summary/`);
        setSummary(response.data);
      } else {
        setSummary(null);
      }
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') console.error("Failed to load orders for financials", error);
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
    return <div className="p-xl text-on-surface-variant">Loading financial overview...</div>;
  }

  return (
    <>
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-xxl gap-lg">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface mb-xs">Financial Overview</h2>
          <p className="font-body-md text-body-md text-on-surface-variant">Manage your earnings, track payouts, and download statements.</p>
        </div>
        <div className="flex gap-md">
          <button className="px-lg py-sm rounded-[16px] border border-outline bg-transparent text-on-surface font-body-md text-body-md hover:bg-surface-container-low transition-colors">
            Download Report
          </button>
          <button className="px-lg py-sm rounded-[16px] bg-primary text-on-primary font-body-md text-body-md hover:scale-[1.02] transition-transform shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
            Request Withdrawal
          </button>
        </div>
      </header>

      {/* Financial Summary Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-lg mb-xxxl">
        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between border-t-4 border-primary">
          <div className="flex justify-between items-start mb-xl">
            <span className="font-body-md text-body-md text-on-surface-variant">Balance for Payout</span>
            <span className="material-symbols-outlined text-primary bg-primary-fixed p-xs rounded-full">account_balance_wallet</span>
          </div>
          <div>
            <div className="font-display-lg text-display-lg text-on-surface mb-xs">Rs. {summary?.payout_balance ?? '0.00'}</div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              From {summary?.completed_orders_count ?? 0} completed orders
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-xl">
            <span className="font-body-md text-body-md text-on-surface-variant">Platform Fee</span>
            <span className="material-symbols-outlined text-on-surface-variant bg-surface-variant p-xs rounded-full">percent</span>
          </div>
          <div>
            <div className="font-headline-md text-headline-md text-on-surface mb-xs">{Number(summary?.platform_fee_rate ?? 0) * 100}%</div>
            <p className="font-data-mono text-data-mono text-on-surface-variant">Rs. {summary?.platform_fee_amount ?? '0.00'} deducted</p>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
          <div className="flex justify-between items-start mb-xl">
            <span className="font-body-md text-body-md text-on-surface-variant">Pending Earnings</span>
            <span className="material-symbols-outlined text-on-surface-variant bg-surface-variant p-xs rounded-full">pending_actions</span>
          </div>
          <div>
            <div className="font-headline-md text-headline-md text-on-surface mb-xs">Rs. {summary?.pending_earnings ?? '0.00'}</div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">From {summary?.pending_orders_count ?? 0} active orders</p>
          </div>
        </div>
      </section>

      {/* Payout History Table */}
      <section className="bg-surface-container-lowest rounded-[24px] shadow-[0_4px_20px_rgba(0,0,0,0.08)] overflow-hidden">
        <div className="px-lg py-xl border-b border-outline-variant flex justify-between items-center bg-surface-container-lowest">
          <h3 className="font-headline-sm text-headline-sm text-on-surface">Ledger</h3>
          <button className="font-body-sm text-body-sm text-primary hover:underline flex items-center gap-xs">
            View All
            <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface border-b border-outline-variant">
                <th className="py-md px-lg font-label-caps text-label-caps text-on-surface-variant">Date</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-on-surface-variant">Reference</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-on-surface-variant text-right">Amount</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-on-surface-variant">Status</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-on-surface-variant text-right">Action</th>
              </tr>
            </thead>
            <tbody className="font-body-sm text-body-sm text-on-surface">
              {!summary || summary.ledger.length === 0 ? (
                 <tr>
                    <td colSpan={5} className="py-md px-lg text-center text-on-surface-variant">No payout history available.</td>
                 </tr>
              ) : (
                summary.ledger.map((payout) => (
                  <tr key={payout.id} className="border-b border-outline-variant hover:bg-surface-container-low transition-colors last:border-b-0">
                    <td className="py-md px-lg font-data-mono text-data-mono">{new Date(payout.date).toLocaleDateString()}</td>
                    <td className="py-md px-lg font-data-mono text-data-mono text-on-surface-variant">{payout.reference}</td>
                    <td className="py-md px-lg text-right font-data-mono text-data-mono text-on-surface">
                      Rs. {payout.amount}
                    </td>
                    <td className="py-md px-lg">
                      <span className="inline-flex items-center px-sm py-xs rounded-full bg-secondary-container text-on-secondary-container font-label-caps text-label-caps gap-xs">
                        <span className="w-2 h-2 rounded-full bg-secondary"></span> {payout.status}
                      </span>
                    </td>
                    <td className="py-md px-lg text-right">
                      <button aria-label="Download statement" className="text-primary hover:text-primary-container transition-colors p-xs" title="Download">
                        <span className="material-symbols-outlined">download</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
