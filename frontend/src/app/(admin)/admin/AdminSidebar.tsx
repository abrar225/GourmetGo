'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '../../../store/useAuthStore';

export default function AdminSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuthStore();

  const navItems = [
    { name: 'Overview', href: '/admin', icon: 'dashboard' },
    { name: 'All Users', href: '/admin/users', icon: 'group' },
    { name: 'All Orders', href: '/admin/orders', icon: 'receipt_long' },
    { name: 'All Restaurants', href: '/admin/restaurants', icon: 'storefront' },
    { name: 'Settlements', href: '/admin/settlements', icon: 'payments' },
    { name: 'System Health', href: '/admin/system', icon: 'health_and_safety' },
  ];

  return (
    <>
    <nav className="fixed left-0 top-0 h-full w-[240px] flex-col py-lg bg-[#222225] border-r border-white/5 z-40 hidden md:flex">
      <div className="px-lg mb-xl">
        <h1 className="font-headline-sm text-headline-sm font-bold text-primary-container">GourmeGo</h1>
        <p className="font-body-sm text-body-sm text-on-surface-variant text-[#8e8e93]">Platform Admin</p>
      </div>

      <div className="flex-1 overflow-y-auto px-md space-y-sm">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              aria-label={item.name}
              title={item.name}
              className={
                isActive
                  ? 'flex items-center gap-md px-md py-sm rounded-lg text-primary-container font-bold border-r-4 border-primary-container bg-primary-container/10 transition-all'
                  : 'flex items-center gap-md px-md py-sm rounded-lg text-[#8e8e93] hover:bg-white/5 transition-all hover:translate-x-1 duration-200'
              }
            >
              <span 
                className="material-symbols-outlined" 
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : {}}
              >
                {item.icon}
              </span>
              <span className="font-body-md text-body-md">{item.name}</span>
            </Link>
          );
        })}
      </div>

      <div className="px-lg mt-auto pt-xl">
        <div className="flex flex-col gap-sm">
          <div className="flex items-center gap-md">
            <div className="w-10 h-10 rounded-full flex items-center justify-center bg-primary-container text-white font-bold text-lg border border-white/10">
              {user?.first_name?.[0] || 'A'}
            </div>
            <div className="overflow-hidden">
              <p className="font-body-sm text-body-sm text-white truncate">
                {user ? `${user.first_name} ${user.last_name}` : 'System Admin'}
              </p>
              <p className="font-label-caps text-label-caps text-[#8e8e93]">Superuser</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="mt-sm w-full py-xs px-sm flex items-center justify-center gap-xs text-[#8e8e93] hover:text-white hover:bg-white/5 rounded-md transition-colors font-body-sm text-body-sm border border-transparent hover:border-white/10"
            aria-label="Sign out"
            title="Sign out"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            Sign Out
          </button>
        </div>
      </div>
    </nav>
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#222225] border-t border-white/10 shadow-[0_-4px_20px_rgba(0,0,0,0.18)]">
      <div className="flex items-center gap-xs overflow-x-auto px-sm py-xs">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={
                isActive
                  ? 'min-w-[76px] flex flex-col items-center justify-center gap-1 rounded-lg px-sm py-xs text-primary-container bg-primary-container/10'
                  : 'min-w-[76px] flex flex-col items-center justify-center gap-1 rounded-lg px-sm py-xs text-[#b8b8c0] hover:bg-white/5'
              }
              aria-label={item.name}
              title={item.name}
            >
              <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
              <span className="text-[10px] leading-tight text-center">{item.name.replace('All ', '').replace('System Health', 'System')}</span>
            </Link>
          );
        })}
        <button
          onClick={logout}
          className="min-w-[76px] flex flex-col items-center justify-center gap-1 rounded-lg px-sm py-xs text-[#b8b8c0] hover:bg-white/5"
          aria-label="Sign out"
          title="Sign out"
        >
          <span className="material-symbols-outlined text-[20px]">logout</span>
          <span className="text-[10px] leading-tight text-center">Exit</span>
        </button>
      </div>
    </nav>
    </>
  );
}
