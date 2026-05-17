'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../lib/api';
import { AuthBrandBar, AuthField, RegisterProgress, SocialButtons } from '../../components/auth/AuthScaffold';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    password: '',
    password_confirm: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/register/customer/', form);
      router.push(`/login?notice=verify-email&email=${encodeURIComponent(form.email)}`);
    } catch (submissionError) {
      setError(getApiErrorMessage(submissionError, 'Could not create your customer account.'));
      setLoading(false);
    }
  };

  return (
    <main className="st-auth-page">
      <AuthBrandBar />
      <div style={{ width: '100%' }}>
        <RegisterProgress />
        <section className="st-auth-card" style={{ margin: '0 auto' }}>
          <div className="st-auth-head">
            <h2>Create Account</h2>
            <p>Join GourmeGo for curated culinary experiences.</p>
          </div>
          {error ? <div className="st-auth-error" role="alert">{error}</div> : null}
          <form className="st-auth-form" onSubmit={handleSubmit}>
            <AuthField label="First Name" name="first_name" value={form.first_name} onChange={(value) => updateField('first_name', value)} icon="person" placeholder="Jane" />
            <AuthField label="Last Name" name="last_name" value={form.last_name} onChange={(value) => updateField('last_name', value)} icon="person" placeholder="Doe" />
            <AuthField label="Email" name="email" type="email" value={form.email} onChange={(value) => updateField('email', value)} icon="mail" placeholder="jane@example.com" required />
            <AuthField label="Phone Number" name="phone" type="tel" value={form.phone_number} onChange={(value) => updateField('phone_number', value)} icon="call" placeholder="+1 (555) 000-0000" />
            <AuthField label="Password" name="password" type="password" value={form.password} onChange={(value) => updateField('password', value)} icon="lock" placeholder="Min. 8 characters" required minLength={8} />
            <AuthField label="Confirm Password" name="password_confirm" type="password" value={form.password_confirm} onChange={(value) => updateField('password_confirm', value)} icon="lock" placeholder="Confirm password" required minLength={8} />
            <button className="st-auth-submit" type="submit" disabled={loading}>
              {loading ? 'Creating account...' : 'Continue to Verify'}
            </button>
          </form>
          <SocialButtons />
        </section>
        <div className="st-auth-foot">
          Already have an account? <Link href="/login">Log in</Link>
          <div style={{ marginTop: 12 }}>
            <Link href="/register/vendor">Vendor registration</Link> · <Link href="/register/delivery">Rider registration</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
