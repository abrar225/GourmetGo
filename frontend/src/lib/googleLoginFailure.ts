import { getApiErrorMessage } from './api';

const GOOGLE_LOGIN_FAILURE_KEY = 'gourmego_google_login_failure';

export function storeGoogleLoginFailure(reason: string): void {
  if (typeof window === 'undefined' || !reason.trim()) return;
  window.sessionStorage.setItem(GOOGLE_LOGIN_FAILURE_KEY, reason.trim());
}

export function readGoogleLoginFailure(): string {
  if (typeof window === 'undefined') return '';
  return window.sessionStorage.getItem(GOOGLE_LOGIN_FAILURE_KEY) || '';
}

export function clearGoogleLoginFailure(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(GOOGLE_LOGIN_FAILURE_KEY);
}

export function describeGoogleLoginError(error: unknown, fallback = 'Could not complete Google login.'): string {
  return getApiErrorMessage(error, fallback);
}
