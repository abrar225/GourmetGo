'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import ProtectedRoute from '../../../components/layout/ProtectedRoute';
import { useAuthStore } from '../../../store/useAuthStore';

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

const navItems: NavItem[] = [
  { href: '/vendor', label: 'Dashboard', icon: 'dashboard' },
  { href: '/vendor/orders', label: 'Orders', icon: 'restaurant_menu' },
  { href: '/vendor/menu', label: 'Menu', icon: 'menu_book' },
  { href: '/vendor/analytics', label: 'Analytics', icon: 'monitoring' },
  { href: '/vendor/financial', label: 'Finances', icon: 'payments' },
  { href: '/vendor/settings', label: 'Settings', icon: 'settings' },
];

export default function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // ✅ Granular selector — actions are stable references, still benefit from not subscribing to full store
  const logout = useAuthStore((state) => state.logout);

  return (
    <ProtectedRoute allowedRoles={['restaurant_owner']}>
      <div className="bg-background text-on-background font-body-md antialiased flex min-h-screen">
        {/* SideNavBar Component */}
        <nav className="hidden md:flex flex-col fixed left-0 top-0 h-full w-[240px] bg-surface-container-low dark:bg-surface-container-lowest py-lg border-r border-outline-variant z-50">
          <div className="px-lg mb-xl flex flex-col items-start gap-md">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-primary-container">
              {/* Add a default placeholder or use user's restaurant logo */}
              <Image
                alt="Vendor store logo"
                className="w-full h-full object-cover"
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuAAb2XwK-YaAiif1ghlL9Q684WD1vIC7UbOYvT6coDbw44o8y26jWxOeFh3vESN63tLlvqysu7pxpXnMSQRPNkA1PfUR0jePwqIMTsnJA0RYvOQd82Bbx-jCldn5BEI6kkf4Jg8184dn3izfVpaM6b5kV8SGSsVr7kbjWmKjLhtIPEpBXOgBbKEXReXNMaJWtbvo8iLN_MiPIc1l4uMtZMBROjMi4X9lJLPLIalIMboyaDCj5Z7GQZd4UVDplTc0wT5PWqTGRTCOZY"
                width={64}
                height={64}
              />
            </div>
            <div>
              <h1 className="font-headline-sm text-headline-sm font-bold text-primary dark:text-primary-fixed">GourmeGo Vendor</h1>
              <p className="font-body-sm text-body-sm text-on-surface-variant">Premium Partner Portal</p>
            </div>
          </div>

          <ul className="flex flex-col w-full gap-sm">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    title={item.label}
                    className={`flex items-center gap-md px-lg py-sm font-bold w-full transition-all duration-200 ${
                      isActive
                        ? 'text-primary border-r-4 border-primary bg-primary-fixed'
                        : 'text-on-surface-variant hover:bg-surface-container-high hover:translate-x-1'
                    }`}
                  >
                    <span className={`material-symbols-outlined ${isActive ? 'filled text-primary' : ''}`} data-icon={item.icon}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="mt-auto px-lg flex flex-col gap-sm">
            <button className="w-full bg-[#1C1C2E] text-on-secondary py-md rounded-[16px] font-body-md flex items-center justify-center gap-sm hover:scale-[1.02] transition-transform" aria-label="View live store" title="View live store">
              <span>View Live Store</span>
              <span className="material-symbols-outlined text-[18px]">open_in_new</span>
            </button>
            <button className="w-full bg-surface-container-highest text-on-surface-variant py-md rounded-[16px] font-body-md flex items-center justify-center gap-sm hover:scale-[1.02] transition-transform" onClick={logout} aria-label="Sign out" title="Sign out">
              <span>Sign Out</span>
              <span className="material-symbols-outlined text-[18px]">logout</span>
            </button>
          </div>
        </nav>

        {/* Main Content Canvas */}
        <main className="flex-1 md:ml-[240px] p-lg pb-24 md:p-xl lg:p-xxl max-w-container-max mx-auto w-full">
          {children}
        </main>

        {/* BottomNavBar for Mobile (Visible only on md:hidden) */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 w-full z-50 bg-surface dark:bg-surface-dim shadow-[0_-4px_20px_rgba(0,0,0,0.08)] rounded-t-xl">
          <div className="flex items-center gap-xs overflow-x-auto px-sm py-xs">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`min-w-[76px] flex flex-col items-center justify-center p-2 ${isActive ? 'text-primary' : 'text-on-surface-variant'}`}
                aria-label={item.label}
                title={item.label}
              >
                <span className={`material-symbols-outlined ${isActive ? 'filled' : ''}`}>{item.icon}</span>
                <span className="font-label-caps text-label-caps mt-1">{item.label}</span>
              </Link>
            );
          })}
          <button
            className="min-w-[76px] flex flex-col items-center justify-center p-2 text-on-surface-variant"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="font-label-caps text-label-caps mt-1">Exit</span>
          </button>
          </div>
        </nav>
      </div>
    </ProtectedRoute>
  );
}
