import { useSyncExternalStore } from 'react';
import { readGoogleLoginFailure } from './googleLoginFailure';

export function getAuthNoticeMessage(search: string): string {
  const params = new URLSearchParams(search);
  const notice = params.get('notice');
  const emailVerified = params.get('email_verified');

  if (notice === 'verify-email') {
    return 'Please verify your email address before logging in.';
  }
  if (notice === 'google-not-configured') {
    return 'Google login is not configured for this environment.';
  }
  if (notice === 'google-login-failed') {
    const reason = params.get('reason') || readGoogleLoginFailure();
    return reason
      ? `Could not complete Google login: ${reason}`
      : 'Could not complete Google login. Please try again.';
  }
  if (emailVerified === 'success') {
    return 'Email verified successfully. You can log in now.';
  }
  if (emailVerified === 'already') {
    return 'Email is already verified. You can log in now.';
  }

  return '';
}

export function useAuthNoticeMessage(): string {
  const search = useSyncExternalStore(
    (onStoreChange) => {
      const frame = window.requestAnimationFrame(onStoreChange);
      window.addEventListener('popstate', onStoreChange);
      window.addEventListener('hashchange', onStoreChange);
      return () => {
        window.cancelAnimationFrame(frame);
        window.removeEventListener('popstate', onStoreChange);
        window.removeEventListener('hashchange', onStoreChange);
      };
    },
    () => window.location.search,
    () => ''
  );

  return getAuthNoticeMessage(search);
}
