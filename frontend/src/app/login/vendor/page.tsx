'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../../lib/api';
import { useAuthNoticeMessage } from '../../../lib/authNotice';
import { useAuthStore } from '../../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';
import EmailVerificationPrompt from '../../../components/auth/EmailVerificationPrompt';
import { AuthField, SocialButtons } from '../../../components/auth/AuthScaffold';

export default function VendorLoginPage() {
  const router = useRouter();
  // ✅ Granular shallow selector
  const { login, isAuthenticated, user, checkAuth } = useAuthStore(
    useShallow((s) => ({
      login: s.login,
      isAuthenticated: s.isAuthenticated,
      user: s.user,
      checkAuth: s.checkAuth,
    }))
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const noticeMessage = useAuthNoticeMessage();
  const [loading, setLoading] = useState(false);
  const authMessage = noticeMessage || error;
  const showVerificationHelp = authMessage.toLowerCase().includes('verify your email');

  // ✅ Mount guard
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'restaurant_owner') router.push('/vendor');
  }, [isAuthenticated, user, router]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/auth/login/vendor/', { email, password });
      await login(response.data.access, response.data.refresh, true);
      router.push('/vendor');
    } catch (submissionError) {
      setError(getApiErrorMessage(submissionError, 'Vendor login failed.'));
      setLoading(false);
    }
  };

  return (
    <main className="st-auth-page">
      <section className="st-auth-card">
        <div className="st-auth-head brand">
          <h1>GourmeGo</h1>
          <p>Restaurant partner portal.</p>
        </div>
        {authMessage ? <div className="st-auth-error" role="alert">{authMessage}</div> : null}
        <EmailVerificationPrompt email={email} onEmailFromNotice={setEmail} visible={showVerificationHelp} />
        <form className="st-auth-form" onSubmit={handleSubmit}>
          <AuthField label="Business Email" name="email" type="email" value={email} onChange={setEmail} icon="mail" required />
          <AuthField label="Password" name="password" type="password" value={password} onChange={setPassword} icon="lock" required />
          <button className="st-auth-submit" type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Log In'}
          </button>
        </form>
        <SocialButtons />
        <div className="st-auth-foot">
          New restaurant partner? <Link href="/register/vendor">Sign up</Link>
          <div style={{ marginTop: 12 }}><Link href="/login">Customer login</Link></div>
        </div>
      </section>
    </main>
  );
}
