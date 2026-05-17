'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import ProtectedRoute from '../../../components/layout/ProtectedRoute';
import { useAuthStore } from '../../../store/useAuthStore';

export default function RiderLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // ✅ Granular selector
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const navItems = [
    { href: '/rider', label: 'Dashboard', icon: 'dashboard' },
    { href: '/rider/deliveries', label: 'Deliveries', icon: 'two_wheeler' },
    { href: '/rider/earnings', label: 'Earnings', icon: 'payments' },
    { href: '/rider/ratings', label: 'Ratings', icon: 'star' },
    { href: '/rider/profile', label: 'Profile', icon: 'person' },
    { href: '/rider/support', label: 'Support', icon: 'support_agent' },
  ];

  return (
    <ProtectedRoute allowedRoles={['delivery_partner']}>
      <div className="bg-background text-on-surface font-body-md antialiased min-h-screen flex">
        {/* SideNavBar */}
        <nav className="hidden md:flex bg-surface-container-low dark:bg-surface-container-lowest text-primary dark:text-primary-fixed font-body-md text-body-md docked left-0 h-full w-[240px] fixed top-0 flex-col py-lg z-50 shadow-sm border-r border-outline-variant/30">
          <div className="px-lg mb-xl">
            <h1 className="font-headline-sm text-headline-sm font-bold text-primary">GourmeGo</h1>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-sm">Rider Portal</p>
          </div>
          <ul className="flex flex-col gap-sm px-md flex-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    title={item.label}
                    className={`flex items-center gap-md px-md py-sm rounded-lg transition-all duration-200 ${
                      isActive
                        ? 'text-primary font-bold border-r-4 border-primary bg-primary-fixed'
                        : 'text-on-surface-variant hover:bg-surface-container-high hover:translate-x-1'
                    }`}
                  >
                    <span className={`material-symbols-outlined ${isActive ? 'fill' : ''}`}>{item.icon}</span>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto px-lg">
            <div className="flex items-center gap-md mt-lg pt-lg border-t border-outline-variant/50">
              <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center text-on-primary font-bold">
                {user?.first_name?.[0] || 'R'}
              </div>
              <div>
                <p className="font-body-sm text-body-sm font-medium text-on-surface">{user?.first_name || 'Rider'} {user?.last_name}</p>
                <p className="font-label-caps text-label-caps text-on-surface-variant">Pro Rider</p>
              </div>
            </div>
            <button className="mt-md w-full rounded-lg bg-surface-container-high px-md py-sm text-on-surface-variant hover:bg-surface-container-highest" onClick={logout} aria-label="Sign out" title="Sign out">
              <span className="material-symbols-outlined text-[18px] align-middle">logout</span> Sign Out
            </button>
          </div>
        </nav>

        {/* Main Content Canvas */}
        <main className="flex-1 ml-0 md:ml-[240px] px-md md:px-xl py-xl pb-24 md:pb-xl max-w-container-max mx-auto w-full">
          {children}
        </main>

        {/* BottomNavBar for Mobile */}
        <nav className="md:hidden bg-surface dark:bg-surface-dim text-primary dark:text-primary-fixed font-label-caps text-label-caps docked full-width bottom-0 rounded-t-xl shadow-[0_-4px_20px_rgba(0,0,0,0.08)] fixed w-full z-50">
          <div className="flex items-center gap-xs overflow-x-auto px-sm py-xs">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-w-[72px] flex-col items-center justify-center p-2 rounded-xl active:scale-95 transition-all ${
                  isActive
                    ? 'bg-primary-container text-on-primary-container'
                    : 'text-on-surface-variant hover:bg-surface-container-high'
                }`}
                aria-label={item.label}
                title={item.label}
              >
                <span className={`material-symbols-outlined ${isActive ? 'fill' : ''}`}>{item.icon}</span>
                <span className="mt-xs text-[10px]">{item.label}</span>
              </Link>
            );
          })}
          <button
            className="flex min-w-[72px] flex-col items-center justify-center rounded-xl p-2 text-on-surface-variant active:scale-95"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="mt-xs text-[10px]">Exit</span>
          </button>
          </div>
        </nav>
      </div>
    </ProtectedRoute>
  );
}
