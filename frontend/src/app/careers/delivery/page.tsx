'use client';

import Link from 'next/link';

export default function DeliveryCareerPage() {
  return (
    <div className="auth-shell">
      <div className="surface-card section-shell" style={{ width: 'min(900px, 100%)' }}>
        <h1 style={{ color: '#201810', fontSize: 'clamp(2.2rem, 5vw, 3.8rem)' }}>Career Option: Delivery Partner</h1>
        <p style={{ color: '#6d6156', marginTop: '0.8rem' }}>
          Rider onboarding requires KYC and document verification before assignments go live. This keeps operations safer for partners and customers.
        </p>
        <div style={{ marginTop: '1.2rem', display: 'grid', gap: '0.55rem', color: '#5d5147' }}>
          <p>• Government ID proof</p>
          <p>• Driving license details</p>
          <p>• Vehicle registration details</p>
          <p>• Emergency contact details</p>
        </div>
        <div style={{ marginTop: '1.2rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link href="/register/delivery"><button className="btn btn-primary">Start Delivery Registration</button></Link>
          <Link href="/login/delivery"><button className="btn btn-soft">Rider Login</button></Link>
        </div>
      </div>
    </div>
  );
}
