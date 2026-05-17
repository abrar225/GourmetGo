'use client';
import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import CartSidebar from '../../components/cart/CartSidebar';
import Symbol from '../../components/ui/Symbol';
import { useAuthStore } from '../../store/useAuthStore';

function Sidebar({ userName }: { userName: string }) {
  return (
    <aside className="st-sidebar">
      <Link href="/" className="st-brand">GourmeGo</Link>
      <div className="st-profile">
        <div className="st-avatar"><div className="st-placeholder-media"><Symbol name="person" size={42} /></div></div>
        <div>
          <div className="st-profile-title">{userName}</div>
          <div className="st-profile-subtitle">Customer</div>
        </div>
      </div>
      <nav className="st-nav">
        <CustomerNavLinks />
      </nav>
    </aside>
  );
}

function BottomNav() {
  return (
    <nav className="st-bottom-nav">
      <CustomerNavLinks mobile />
    </nav>
  );
}

function CustomerNavLinks({ mobile }: { mobile?: boolean }) {
  const pathname = usePathname();
  const links = [
    { href: '/', label: 'Home', icon: 'home' },
    { href: '/orders', label: 'Orders', icon: 'shopping_bag' },
    { href: '/profile', label: 'Profile', icon: 'person' },
  ];
  return (
    <>
      {links.map((link) => {
        const active = pathname === link.href;
        const content = (
          <>
            <Symbol name={link.icon} />
            {mobile ? <span>{link.label}</span> : link.label}
          </>
        );
        return (
          <Link className={active ? 'active' : ''} href={link.href} key={link.href}>
            {content}
          </Link>
        );
      })}
    </>
  );
}

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const checkAuth = useAuthStore((state) => state.checkAuth);

  const hasMounted = useRef(false);
  useEffect(() => {
    if (hasMounted.current) return;
    hasMounted.current = true;
    checkAuth();
  }, [checkAuth]);

  const userName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.email || (isLoading ? 'Loading...' : 'Guest');

  return (
    <div className="app-shell customer-stitch-shell">
      <div className="st-page with-sidebar with-mobile-nav">
        <Sidebar userName={userName} />
        {children}
        <BottomNav />
      </div>
      <CartSidebar />
    </div>
  );
}
