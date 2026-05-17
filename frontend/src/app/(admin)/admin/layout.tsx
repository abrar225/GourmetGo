import React from 'react';
import ProtectedRoute from '../../../components/layout/ProtectedRoute';
import AdminSidebar from './AdminSidebar';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute allowedRoles={['admin']}>
      <div className="flex min-h-screen bg-[#1a1a1c] text-white overflow-hidden dark">
        <AdminSidebar />
        
        {/* Main Content Canvas */}
        <main className="flex-1 ml-0 md:ml-[240px] p-4 pb-24 md:p-xxl overflow-y-auto w-full relative">
          {children}
        </main>
      </div>
      <style>{`
        .dark body {
             background-color: #1a1a1c !important; 
             color: #ffffff;
        }
        
        .glass-card {
            background: rgba(255, 255, 255, 0.03);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.05);
        }
      `}</style>
    </ProtectedRoute>
  );
}
