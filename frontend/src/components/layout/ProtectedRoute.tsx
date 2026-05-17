'use client';
import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore, UserRole } from '../../store/useAuthStore';
import { useShallow } from 'zustand/shallow';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  // ✅ Granular shallow selector — only re-renders when these four values change
  const { isAuthenticated, isLoading, user, checkAuth } = useAuthStore(
    useShallow((s) => ({
      isAuthenticated: s.isAuthenticated,
      isLoading: s.isLoading,
      user: s.user,
      checkAuth: s.checkAuth,
    }))
  );
  const router = useRouter();

  // ✅ Mount guard — checkAuth runs exactly once, not on every store update
  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      if (allowedRoles?.includes('admin')) {
        router.push('/login/admin');
        return;
      }
      if (allowedRoles?.includes('restaurant_owner')) {
        router.push('/login/vendor');
        return;
      }
      if (allowedRoles?.includes('delivery_partner')) {
        router.push('/login/delivery');
        return;
      }
      router.push('/login');
    } else if (!isLoading && isAuthenticated && user && allowedRoles) {
      if (!allowedRoles.includes(user.role)) {
        // Redirect unauthorized roles back to their default dashboard
        if (user.role === 'admin') router.push('/admin');
        else if (user.role === 'restaurant_owner') router.push('/vendor');
        else if (user.role === 'delivery_partner') router.push('/rider');
        else router.push('/');
      }
    }
  }, [isLoading, isAuthenticated, user, router, allowedRoles]);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--text-muted)' }}>Loading GourmeGo Security...</p>
      </div>
    );
  }

  if (
    isAuthenticated &&
    user &&
    user.approval_required &&
    user.can_access_dashboard === false &&
    allowedRoles &&
    allowedRoles.includes(user.role)
  ) {
    const isRejected = user.verification_status === 'rejected';
    return (
      <div style={{ display: 'flex', minHeight: '100vh', justifyContent: 'center', alignItems: 'center', padding: 'var(--space-6)' }}>
        <div className="surface-card section-shell" style={{ maxWidth: '760px' }}>
          <h2 style={{ color: '#201810', fontSize: '2.4rem' }}>
            {isRejected ? 'Registration could not be approved' : 'Verification in progress'}
          </h2>
          <p style={{ color: '#6d6156', marginTop: '0.7rem' }}>
            {user.verification_message ||
              'Your account needs admin verification before you can access this dashboard.'}
          </p>
          {isRejected ? (
            <p style={{ color: '#8c3a2f', marginTop: '0.65rem' }}>
              {user.verification_rejection_reason || 'Please review your submitted details and re-apply.'}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.1rem' }}>
            <Link href="/">
              <button className="btn btn-primary">Go to Home</button>
            </Link>
            <Link href="/login">
              <button className="btn btn-soft">Switch Account</button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Prevent flashing of unauthorized content
  if (!isAuthenticated || (allowedRoles && user && !allowedRoles.includes(user.role))) {
    return null;
  }

  return <>{children}</>;
}
