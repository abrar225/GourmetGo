'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api, { getApiErrorMessage } from '../../../lib/api';
import { clearGoogleLoginFailure, describeGoogleLoginError, storeGoogleLoginFailure } from '../../../lib/googleLoginFailure';
import { supabase } from '../../../lib/supabaseAuth';
import { useAuthStore } from '../../../store/useAuthStore';

export default function AuthCallbackPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [message, setMessage] = useState('Signing you in with Google...');

  useEffect(() => {
    const completeLogin = async () => {
      const queryParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const providerError =
        queryParams.get('error_description') ||
        queryParams.get('error') ||
        hashParams.get('error_description') ||
        hashParams.get('error');
      if (providerError) {
        storeGoogleLoginFailure(providerError);
        router.replace('/login?notice=google-login-failed');
        return;
      }

      if (!supabase) {
        router.replace('/login?notice=google-not-configured');
        return;
      }

      const hashAccessToken = hashParams.get('access_token');
      const hashRefreshToken = hashParams.get('refresh_token');
      if (hashAccessToken && hashRefreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: hashAccessToken,
          refresh_token: hashRefreshToken,
        });
        if (error) {
          storeGoogleLoginFailure(error.message);
          router.replace('/login?notice=google-login-failed');
          return;
        }
        window.history.replaceState(null, '', '/auth/callback');
      }

      const { data, error } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token || hashAccessToken;
      if (error || !accessToken) {
        storeGoogleLoginFailure(error?.message || 'Supabase did not return a login session.');
        router.replace('/login?notice=google-login-failed');
        return;
      }

      try {
        const response = await api.post('/auth/social/supabase/', { access_token: accessToken });
        await login(response.data.access, response.data.refresh, true, response.data.user);
        clearGoogleLoginFailure();
        router.replace('/profile');
      } catch (error) {
        const reason = describeGoogleLoginError(error, 'Could not complete Google login.');
        storeGoogleLoginFailure(reason);
        setMessage(getApiErrorMessage(error, reason));
        router.replace('/login?notice=google-login-failed');
      }
    };

    completeLogin();
  }, [login, router]);

  return (
    <main className="st-auth-page">
      <section className="st-auth-card">
        <div className="st-auth-head brand">
          <h1>GourmeGo</h1>
          <p>{message}</p>
        </div>
      </section>
    </main>
  );
}
