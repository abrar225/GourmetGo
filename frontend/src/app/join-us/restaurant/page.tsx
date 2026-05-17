'use client';

import Link from 'next/link';

export default function JoinRestaurantPage() {
  return (
    <div className="auth-shell">
      <div className="surface-card section-shell" style={{ width: 'min(900px, 100%)' }}>
        <h1 style={{ color: '#201810', fontSize: 'clamp(2.2rem, 5vw, 3.8rem)' }}>Join GourmeGo as a Restaurant Partner</h1>
        <p style={{ color: '#6d6156', marginTop: '0.8rem' }}>
          We require business and compliance verification before activation. This protects customers and genuine restaurant partners from fraud.
        </p>
        <div style={{ marginTop: '1.2rem', display: 'grid', gap: '0.55rem', color: '#5d5147' }}>
          <p>• Business registration/license details</p>
          <p>• Food safety certification details</p>
          <p>• Owner identity proof</p>
          <p>• Bank payout verification details</p>
          <p>• Initial restaurant profile and address</p>
        </div>
        <div style={{ marginTop: '1.2rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link href="/register/vendor"><button className="btn btn-primary">Start Vendor Registration</button></Link>
          <Link href="/login/vendor"><button className="btn btn-soft">Vendor Login</button></Link>
        </div>
      </div>
    </div>
  );
}
