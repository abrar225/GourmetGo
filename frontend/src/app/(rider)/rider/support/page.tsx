'use client';

import React, { useEffect, useState } from 'react';
import { riderApi, getApiErrorMessage } from '../../../../lib/api';

interface SupportTicket {
  id: number;
  status: string;
  status_label?: string;
  category: string;
  category_label?: string;
  subject: string;
  description: string;
  created_at: string;
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState({ category: 'delivery', subject: '', description: '' });
  const [submitLoading, setSubmitLoading] = useState(false);

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const data = await riderApi.getSupportTickets<SupportTicket>();
      setTickets(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load support tickets'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTickets();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitLoading(true);
      await riderApi.createSupportTicket(formData);
      setFormData({ category: 'delivery', subject: '', description: '' });
      setIsFormOpen(false);
      void fetchTickets();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to submit ticket'));
    } finally {
      setSubmitLoading(false);
    }
  };

  if (loading && tickets.length === 0) return <div className="p-xl text-center">Loading Support...</div>;

  return (
    <div className="flex flex-col gap-xxl">
      {/* Hero & Search */}
      <section className="max-w-2xl">
        <h1 className="font-display-lg text-display-lg-mobile md:text-display-lg text-on-surface mb-sm">How can we help?</h1>
        <p className="font-body-lg text-body-lg text-on-surface-variant mb-xl">Search our knowledge base or browse categories below for fast assistance.</p>
        <div className="relative bg-surface-container-lowest rounded-[16px] border border-outline-variant shadow-sm focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all">
          <span className="material-symbols-outlined absolute left-md top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
          <input className="w-full bg-transparent border-none pl-xxl pr-lg py-md font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:ring-0 rounded-[16px]" placeholder="Search for articles, topics, or keywords..." type="text"/>
        </div>
      </section>

      {error && <div className="bg-error-container text-on-error-container p-md rounded-lg" role="alert">{error}</div>}

      {/* Categorized FAQ Tiles (Bento Grid) */}
      <section>
        <h2 className="font-headline-md text-headline-md text-on-surface mb-xl">Help Topics</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
          {/* Tile 1 */}
          <div className="group block bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.12)] transition-all duration-300 border border-transparent hover:border-outline-variant/30 relative overflow-hidden cursor-pointer">
            <div className="w-12 h-12 rounded-[12px] bg-surface-variant flex items-center justify-center mb-md group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-primary">local_shipping</span>
            </div>
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-xs">Delivery Issues</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-lg">Navigation, order handoffs, and customer location problems.</p>
            <span className="font-label-caps text-label-caps text-primary flex items-center gap-xs mt-auto">
              View Articles <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </span>
          </div>
          {/* Tile 2 */}
          <div className="group block bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.12)] transition-all duration-300 border border-transparent hover:border-outline-variant/30 relative overflow-hidden cursor-pointer">
            <div className="w-12 h-12 rounded-[12px] bg-secondary-container flex items-center justify-center mb-md group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-secondary">account_balance_wallet</span>
            </div>
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-xs">Payments</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-lg">Earnings breakdown, payout schedules, and tip management.</p>
            <span className="font-label-caps text-label-caps text-primary flex items-center gap-xs mt-auto">
              View Articles <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </span>
          </div>
          {/* Tile 3 */}
          <div className="group block bg-surface-container-lowest rounded-[24px] p-lg shadow-[0_4px_20px_rgba(0,0,0,0.08)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.12)] transition-all duration-300 border border-transparent hover:border-outline-variant/30 relative overflow-hidden cursor-pointer">
            <div className="w-12 h-12 rounded-[12px] bg-tertiary-container/20 flex items-center justify-center mb-md group-hover:scale-105 transition-transform">
              <span className="material-symbols-outlined text-tertiary">manage_accounts</span>
            </div>
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-xs">Account</h3>
            <p className="font-body-sm text-body-sm text-on-surface-variant mb-lg">Profile updates, vehicle changes, and document verification.</p>
            <span className="font-label-caps text-label-caps text-primary flex items-center gap-xs mt-auto">
              View Articles <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </span>
          </div>
        </div>
      </section>

      {/* Live Chat / Contact CTA */}
      <section className="bg-primary-fixed rounded-[24px] p-xl md:p-xxxl shadow-[0_4px_20px_rgba(0,0,0,0.08)] flex flex-col md:flex-row items-center justify-between gap-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary-container rounded-full blur-3xl opacity-20 -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>
        <div className="z-10 text-center md:text-left">
          <h2 className="font-headline-md text-headline-md text-on-primary-fixed mb-sm">Need immediate assistance?</h2>
          <p className="font-body-md text-body-md text-on-primary-fixed-variant max-w-md">Our support team is available 24/7 to help you with active orders or urgent inquiries.</p>
        </div>
        <div className="z-10 flex flex-col sm:flex-row gap-md w-full md:w-auto">
          <button className="bg-primary text-on-primary rounded-[16px] px-lg py-md font-body-md text-body-md font-medium hover:scale-105 active:scale-95 transition-transform flex items-center justify-center gap-sm shadow-sm">
            <span className="material-symbols-outlined">chat_bubble</span>
            Live Chat
          </button>
          <button 
            onClick={() => setIsFormOpen(!isFormOpen)}
            className="bg-surface-container-lowest text-on-surface rounded-[16px] px-lg py-md font-body-md text-body-md font-medium hover:bg-surface transition-colors flex items-center justify-center gap-sm border border-outline-variant shadow-sm"
          >
            <span className="material-symbols-outlined">mail</span>
            Send Message
          </button>
        </div>
      </section>

      {/* Support Ticket Form */}
      {isFormOpen && (
        <section className="bg-surface-container-lowest rounded-[24px] p-xl shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
          <h3 className="font-headline-sm text-headline-sm text-on-surface mb-md">Submit a Request</h3>
          <form onSubmit={handleSubmit} className="flex flex-col gap-md max-w-2xl">
            <div>
              <label className="block font-body-sm text-on-surface-variant mb-xs">Category</label>
              <select 
                value={formData.category}
                onChange={e => setFormData({...formData, category: e.target.value})}
                className="w-full bg-surface rounded-[12px] border-outline-variant text-on-surface font-body-md focus:ring-primary focus:border-primary p-sm"
              >
                <option value="delivery">Delivery Issue</option>
                <option value="payment">Payment Issue</option>
                <option value="account">Account Issue</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block font-body-sm text-on-surface-variant mb-xs">Subject</label>
              <input 
                required
                type="text" 
                value={formData.subject}
                onChange={e => setFormData({...formData, subject: e.target.value})}
                className="w-full bg-surface rounded-[12px] border-outline-variant text-on-surface font-body-md focus:ring-primary focus:border-primary p-sm" 
              />
            </div>
            <div>
              <label className="block font-body-sm text-on-surface-variant mb-xs">Description</label>
              <textarea 
                required
                rows={4}
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
                className="w-full bg-surface rounded-[12px] border-outline-variant text-on-surface font-body-md focus:ring-primary focus:border-primary p-sm"
              ></textarea>
            </div>
            <button 
              type="submit" 
              disabled={submitLoading}
              className="self-start bg-primary text-on-primary rounded-[16px] px-xl py-md font-body-md font-medium hover:scale-105 active:scale-95 transition-transform"
            >
              {submitLoading ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        </section>
      )}

      {/* Existing Tickets */}
      {tickets.length > 0 && (
        <section>
          <h3 className="font-headline-sm text-headline-sm text-on-surface mb-lg">Your Recent Tickets</h3>
          <div className="flex flex-col gap-md">
            {tickets.map(ticket => (
              <div key={ticket.id} className="bg-surface-container-lowest rounded-[16px] p-md border border-outline-variant/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-md">
                <div>
                  <div className="flex items-center gap-sm mb-xs">
                    <span className="font-label-caps text-label-caps text-primary bg-primary-container/20 px-sm py-[2px] rounded-full">
                      {ticket.status_label || ticket.status}
                    </span>
                    <span className="font-body-sm text-on-surface-variant">{ticket.category_label || ticket.category}</span>
                  </div>
                  <h4 className="font-body-lg font-bold text-on-surface">{ticket.subject}</h4>
                  <p className="font-body-sm text-on-surface-variant mt-xs line-clamp-1">{ticket.description}</p>
                </div>
                <span className="font-data-mono text-on-surface-variant">
                  {new Date(ticket.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
