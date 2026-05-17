'use client';

import { useEffect, useState } from 'react';
import api, { getApiErrorMessage } from '../../lib/api';

type ResendResponse = {
  detail?: string;
  verification_url?: string;
};

type EmailVerificationPromptProps = {
  email: string;
  onEmailFromNotice?: (email: string) => void;
  visible: boolean;
};

function readEmailFromUrl(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('email') || '';
}

export default function EmailVerificationPrompt({
  email,
  onEmailFromNotice,
  visible,
}: EmailVerificationPromptProps) {
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [verificationUrl, setVerificationUrl] = useState('');

  useEffect(() => {
    const urlEmail = readEmailFromUrl();
    if (urlEmail && !email) {
      onEmailFromNotice?.(urlEmail);
    }
  }, [email, onEmailFromNotice]);

  if (!visible) return null;

  const targetEmail = email.trim() || readEmailFromUrl().trim();

  const resendVerification = async () => {
    if (!targetEmail) {
      setError('Enter your email address first, then resend the verification link.');
      setMessage('');
      return;
    }

    setResending(true);
    setError('');
    setMessage('');
    setVerificationUrl('');

    try {
      const response = await api.post<ResendResponse>('/auth/resend-verification/', { email: targetEmail });
      setMessage(response.data.detail || 'Verification email sent. Check your inbox and spam folder.');
      if (response.data.verification_url) {
        setVerificationUrl(response.data.verification_url);
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Could not resend the verification email.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div
      style={{
        border: '1px solid rgba(255, 107, 53, 0.22)',
        borderRadius: 14,
        padding: 14,
        marginBottom: 16,
        background: 'rgba(255, 245, 238, 0.78)',
      }}
    >
      <div style={{ fontSize: 14, color: 'var(--st-on-surface)', lineHeight: 1.5 }}>
        Didn&apos;t receive the verification email? Check spam first, then resend the link.
      </div>
      <button
        type="button"
        className="st-auth-submit"
        style={{ marginTop: 12, minHeight: 40 }}
        disabled={resending}
        onClick={() => void resendVerification()}
      >
        {resending ? 'Sending verification...' : 'Resend verification email'}
      </button>
      {message ? (
        <div style={{ marginTop: 10, color: '#006d62', fontSize: 13, lineHeight: 1.5 }} role="status">
          {message}
        </div>
      ) : null}
      {error ? (
        <div style={{ marginTop: 10, color: 'var(--st-error)', fontSize: 13, lineHeight: 1.5 }} role="alert">
          {error}
        </div>
      ) : null}
      {verificationUrl ? (
        <a
          href={verificationUrl}
          style={{ display: 'inline-block', marginTop: 10, color: 'var(--st-primary)', fontSize: 13, fontWeight: 700 }}
        >
          Open local verification link
        </a>
      ) : null}
    </div>
  );
}
