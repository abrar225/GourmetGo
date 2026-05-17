'use client';

import React, { useEffect, useState } from 'react';
import { riderApi, getApiErrorMessage } from '../../../../lib/api';

interface RiderReview {
  id: number;
  rating: number;
  comment?: string;
  customer_name?: string;
  created_at: string;
}

interface RatingStats {
  average_rating?: number;
}

export default function RatingsPage() {
  const [reviews, setReviews] = useState<RiderReview[]>([]);
  const [stats, setStats] = useState<RatingStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const [reviewsData, dashboardStats] = await Promise.all([
        riderApi.getReviews<RiderReview>(),
        riderApi.getDashboardStats()
      ]);
      setReviews(reviewsData);
      setStats(dashboardStats);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load ratings'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchData();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const ratingCounts = {
    5: reviews.filter(r => Math.round(r.rating) === 5).length,
    4: reviews.filter(r => Math.round(r.rating) === 4).length,
    3: reviews.filter(r => Math.round(r.rating) === 3).length,
    2: reviews.filter(r => Math.round(r.rating) === 2).length,
    1: reviews.filter(r => Math.round(r.rating) === 1).length,
  };
  
  const totalReviews = reviews.length || 1;
  const averageRating = stats?.average_rating ?? 0;

  if (loading) return <div className="p-xl text-center">Loading Ratings...</div>;

  return (
    <div className="flex flex-col gap-xxl">
      {/* Header */}
      <header>
        <h2 className="font-headline-md text-headline-md text-on-surface">Rider Performance Metrics</h2>
        <p className="font-body-lg text-body-lg text-on-surface-variant mt-sm">Your commitment to editorial refinement and punctuality.</p>
      </header>

      {error && <div className="bg-error-container text-on-error-container p-md rounded-lg" role="alert">{error}</div>}

      {/* Bento Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg">
        {/* Overall Rating Card */}
        <section className="lg:col-span-4 bg-white rounded-[24px] p-lg ambient-shadow flex flex-col items-center justify-center text-center">
          <h3 className="font-body-md text-body-md text-on-surface-variant mb-md">Overall Rating</h3>
          <div className="font-display-lg text-display-lg text-primary mb-sm">{averageRating.toFixed(1)}</div>
          <div className="flex gap-xs mb-sm text-[#FF6B35]">
            {[1,2,3,4,5].map(star => (
              <span key={star} className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>
                {averageRating >= star ? 'star' : averageRating >= star - 0.5 ? 'star_half' : 'star'}
              </span>
            ))}
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Based on {reviews.length} reviews</p>
        </section>

        {/* Star Breakdown Card */}
        <section className="lg:col-span-4 bg-white rounded-[24px] p-lg ambient-shadow flex flex-col justify-center">
          <h3 className="font-body-md text-body-md text-on-surface-variant mb-md border-b border-outline-variant/30 pb-sm">Rating Breakdown</h3>
          <div className="flex flex-col gap-sm mt-sm">
            {[5, 4, 3, 2, 1].map(stars => {
              const count = ratingCounts[stars as keyof typeof ratingCounts];
              const percentage = Math.round((count / totalReviews) * 100);
              return (
                <div key={stars} className="flex items-center gap-sm">
                  <span className="font-data-mono text-data-mono w-4">{stars}</span>
                  <span className="material-symbols-outlined text-sm text-[#FF6B35]" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <div className="flex-grow h-2 bg-surface-container rounded-full overflow-hidden">
                    <div className="h-full bg-primary-container rounded-full" style={{ width: `${percentage}%` }}></div>
                  </div>
                  <span className="font-data-mono text-data-mono text-on-surface-variant w-10 text-right">{percentage}%</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Specific Metrics Card */}
        <section className="lg:col-span-4 bg-white rounded-[24px] p-lg ambient-shadow flex flex-col justify-center">
          <h3 className="font-body-md text-body-md text-on-surface-variant mb-md border-b border-outline-variant/30 pb-sm">Service Excellence</h3>
          <div className="mt-md mb-lg">
            <div className="flex justify-between items-end mb-xs">
              <span className="font-body-md text-body-md text-on-surface flex items-center gap-xs">
                <span className="material-symbols-outlined text-primary text-sm">schedule</span>
                Punctuality
              </span>
              <span className="font-headline-sm text-headline-sm text-primary">98%</span>
            </div>
            <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
              <div className="h-full bg-primary-container w-[98%] rounded-full"></div>
            </div>
          </div>
          <div>
            <div className="flex justify-between items-end mb-xs">
              <span className="font-body-md text-body-md text-on-surface flex items-center gap-xs">
                <span className="material-symbols-outlined text-primary text-sm">handshake</span>
                Professionalism
              </span>
              <span className="font-headline-sm text-headline-sm text-primary">99%</span>
            </div>
            <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
              <div className="h-full bg-primary-container w-[99%] rounded-full"></div>
            </div>
          </div>
        </section>
      </div>

      {/* Customer Feedback Section */}
      <section className="mt-xl">
        <div className="flex justify-between items-end mb-lg">
          <h3 className="font-headline-sm text-headline-sm text-on-surface">Recent Accolades</h3>
          <span className="font-label-caps text-label-caps text-on-surface-variant uppercase">Latest 30 Days</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
          {reviews.length > 0 ? reviews.map(review => (
            <div key={review.id} className="bg-white rounded-[24px] p-lg ambient-shadow border border-outline-variant/20 relative overflow-hidden">
              <span className="material-symbols-outlined absolute top-4 right-4 text-surface-container-high text-4xl opacity-50 select-none">format_quote</span>
              <div className="flex items-center gap-sm mb-md">
                <div className="flex text-[#FF6B35]">
                  {[1,2,3,4,5].map(star => (
                    <span key={star} className={`material-symbols-outlined text-sm ${star > review.rating ? 'text-surface-variant' : ''}`} style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  ))}
                </div>
                <span className="font-body-sm text-body-sm text-on-surface-variant ml-auto">
                  {new Date(review.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              </div>
              <p className="font-body-lg text-body-lg text-on-surface italic leading-relaxed mb-md">
                &quot;{review.comment || 'Great service!'}&quot;
              </p>
              <p className="font-label-caps text-label-caps text-on-surface-variant uppercase">— {review.customer_name || 'Customer'}</p>
            </div>
          )) : (
            <div className="col-span-1 md:col-span-2 lg:col-span-3 bg-surface-container-lowest/50 rounded-[24px] p-xl border border-dashed border-outline-variant flex flex-col items-center justify-center min-h-[150px]">
              <p className="font-body-lg text-on-surface-variant">No feedback available yet.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
