'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../lib/api';
import { useAuthNoticeMessage } from '../../lib/authNotice';
import { useAuthStore } from '../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';
import EmailVerificationPrompt from '../../components/auth/EmailVerificationPrompt';
import { AuthField, SocialButtons } from '../../components/auth/AuthScaffold';

export default function LoginPage() {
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

  // ✅ Mount guard — runs checkAuth exactly once
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    if (user.role === 'admin') router.push('/admin');
    else if (user.role === 'restaurant_owner') router.push('/vendor');
    else if (user.role === 'delivery_partner') router.push('/rider');
    else router.push('/');
  }, [isAuthenticated, user, router]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/auth/login/customer/', { email, password });
      await login(response.data.access, response.data.refresh, true);
      router.push('/');
    } catch (submissionError) {
      setError(getApiErrorMessage(submissionError, 'Invalid customer credentials.'));
      setLoading(false);
    }
  };

  return (
    <main className="st-auth-page">
      <section className="st-auth-card">
        <div className="st-auth-head brand">
          <h1>GourmeGo</h1>
          <p>Sign in to curate your culinary journey.</p>
        </div>
        {authMessage ? <div className="st-auth-error" role="alert">{authMessage}</div> : null}
        <EmailVerificationPrompt email={email} onEmailFromNotice={setEmail} visible={showVerificationHelp} />
        <form className="st-auth-form" onSubmit={handleSubmit}>
          <AuthField label="Email Address" name="email" type="email" value={email} onChange={setEmail} icon="mail" required />
          <AuthField label="Password" name="password" type="password" value={password} onChange={setPassword} icon="lock" required />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Link href="#" className="st-auth-link">Forgot password?</Link>
          </div>
          <button className="st-auth-submit" type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Log In'}
          </button>
        </form>
        <SocialButtons />
        <div className="st-auth-foot">
          Don&apos;t have an account? <Link href="/register">Sign up</Link>
          <div style={{ marginTop: 12 }}>
            <Link href="/login/vendor">Vendor</Link> · <Link href="/login/delivery">Rider</Link> · <Link href="/login/admin">Admin</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
