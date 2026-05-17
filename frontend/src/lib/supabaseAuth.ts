import { createClient } from '@supabase/supabase-js';
import { clearGoogleLoginFailure, storeGoogleLoginFailure } from './googleLoginFailure';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '') || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        detectSessionInUrl: false,
        persistSession: false,
        autoRefreshToken: false,
        flowType: 'implicit',
      },
    })
  : null;

export async function startSupabaseGoogleLogin(): Promise<void> {
  clearGoogleLoginFailure();
  if (!supabase || typeof window === 'undefined') {
    window.location.href = '/login?notice=google-not-configured';
    return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        access_type: 'offline',
        prompt: 'select_account',
      },
    },
  });

  if (error) {
    storeGoogleLoginFailure(error.message);
    window.location.href = '/login?notice=google-login-failed';
  }
}
