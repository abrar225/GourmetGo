'use client';

import Link from 'next/link';
import { startSupabaseGoogleLogin } from '../../lib/supabaseAuth';

function AuthIcon({ name }: { name: string }) {
  const common = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'mail':
      return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>;
    case 'lock':
      return <svg {...common}><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>;
    case 'call':
      return <svg {...common}><path d="M22 16.9v2.3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 3.4 2 2 0 0 1 4.1 1.2h2.3a2 2 0 0 1 2 1.7l.4 2.6a2 2 0 0 1-.6 1.8L7.2 8.4a16 16 0 0 0 6.4 6.4l1.1-1.1a2 2 0 0 1 1.8-.6l2.6.4a2 2 0 0 1 1.7 2Z" /></svg>;
    case 'storefront':
      return <svg {...common}><path d="M4 10h16l-1-5H5l-1 5Z" /><path d="M5 10v9h14v-9" /><path d="M9 19v-5h6v5" /></svg>;
    case 'two_wheeler':
      return <svg {...common}><circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" /><path d="M8.5 17h4l2-5h-3l-2 5" /><path d="M13 12h3l2 5" /></svg>;
    case 'badge':
    case 'id_card':
      return <svg {...common}><rect x="4" y="5" width="16" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M13 10h4M13 14h4M7 16h4" /></svg>;
    case 'upload_file':
      return <svg {...common}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /><path d="M12 17v-6M9.5 13.5 12 11l2.5 2.5" /></svg>;
    case 'contacts':
      return <svg {...common}><rect x="4" y="3" width="14" height="18" rx="2" /><path d="M8 7h6M8 17h6" /><circle cx="11" cy="12" r="2" /><path d="M20 7h-2M20 12h-2M20 17h-2" /></svg>;
    case 'person':
    default:
      return <svg {...common}><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="7" r="4" /></svg>;
  }
}

export function AuthBrandBar() {
  return (
    <header className="st-auth-brandbar">
      <Link href="/" className="st-auth-logo">GourmeGo</Link>
    </header>
  );
}

export function RegisterProgress() {
  return (
    <div className="st-progress">
      <div className="st-progress-step active">
        <span className="st-progress-num">1</span>
        <span className="st-label" style={{ color: 'inherit' }}>Account</span>
      </div>
      <div className="st-progress-line" />
      <div className="st-progress-step">
        <span className="st-progress-num">2</span>
        <span className="st-label" style={{ color: 'inherit' }}>Verify</span>
      </div>
      <div className="st-progress-line" />
      <div className="st-progress-step">
        <span className="st-progress-num">3</span>
        <span className="st-label" style={{ color: 'inherit' }}>Done</span>
      </div>
    </div>
  );
}

interface AuthFieldProps {
  label: string;
  name: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  icon?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
}

export function AuthField({
  label,
  name,
  value,
  onChange,
  type = 'text',
  placeholder,
  icon,
  required,
  minLength,
  maxLength,
}: AuthFieldProps) {
  return (
    <div className="st-auth-field">
      <label htmlFor={name}>{label}</label>
      <div className="st-input-wrap">
        {icon ? <span className="st-auth-icon"><AuthIcon name={icon} /></span> : null}
        <input
          id={name}
          name={name}
          className={`st-input ${icon ? 'with-icon' : ''}`}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
        />
      </div>
    </div>
  );
}

export function SocialButtons() {
  return (
    <>
      <div className="st-auth-divider">or continue with</div>
      <div className="st-social-row">
        <button className="st-social-btn" type="button" onClick={() => void startSupabaseGoogleLogin()}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
          </svg>
          Google
        </button>
        <button className="st-social-btn" type="button" disabled>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16.36 12.8c-.03-2.1 1.72-3.12 1.8-3.17-1.02-1.48-2.58-1.68-3.12-1.7-1.32-.14-2.58.78-3.25.78-.68 0-1.7-.76-2.8-.74-1.44.02-2.78.84-3.52 2.13-1.52 2.62-.39 6.48 1.08 8.6.73 1.04 1.58 2.2 2.7 2.16 1.08-.04 1.49-.7 2.8-.7 1.3 0 1.68.7 2.82.68 1.18-.02 1.92-1.04 2.62-2.08.84-1.2 1.18-2.38 1.2-2.44-.03-.02-2.3-.88-2.33-3.52ZM14.18 6.53c.6-.72 1-1.72.9-2.72-.86.04-1.94.6-2.56 1.32-.56.64-1.06 1.68-.94 2.66.98.08 1.98-.5 2.6-1.26Z" />
          </svg>
          Apple
        </button>
      </div>
    </>
  );
}
