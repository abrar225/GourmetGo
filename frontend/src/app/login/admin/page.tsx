'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../../lib/api';
import { useAuthStore } from '../../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';
import { AuthField } from '../../../components/auth/AuthScaffold';

export default function AdminLoginPage() {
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
  const [loading, setLoading] = useState(false);

  // ✅ Mount guard
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') router.push('/admin');
  }, [isAuthenticated, user, router]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/auth/login/admin/', { email, password });
      await login(response.data.access, response.data.refresh, true);
      router.push('/admin');
    } catch (submissionError) {
      setError(getApiErrorMessage(submissionError, 'Admin login failed.'));
      setLoading(false);
    }
  };

  return (
    <main className="st-auth-page">
      <section className="st-auth-card">
        <div className="st-auth-head brand">
          <h1>GourmeGo</h1>
          <p>Secure admin operations login.</p>
        </div>
        {error ? <div className="st-auth-error" role="alert">{error}</div> : null}
        <form className="st-auth-form" onSubmit={handleSubmit}>
          <AuthField label="Admin Email" name="email" type="email" value={email} onChange={setEmail} icon="mail" required />
          <AuthField label="Password" name="password" type="password" value={password} onChange={setPassword} icon="lock" required />
          <button className="st-auth-submit" type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Log In'}
          </button>
        </form>
        <div className="st-auth-foot">
          <Link href="/login">Customer login</Link>
        </div>
      </section>
    </main>
  );
}
