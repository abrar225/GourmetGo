'use client';
import axios from 'axios';
import React, { useCallback, useEffect, useState } from 'react';
import api, { extractResults, getApiErrorMessage } from '../../../../lib/api';
import { useAuthStore } from '../../../../store/useAuthStore';
import AdminActionDialog from '../AdminActionDialog';

interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  phone_number: string;
  date_joined: string;
  is_active: boolean;
  approval_required?: boolean;
  verification_status?: string;
  verification_message?: string;
  verification_rejection_reason?: string;
  verification_documents?: Record<string, unknown> | null;
}

export default function AdminUsersPage() {
  const currentUser = useAuthStore((state) => state.user);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [processingAction, setProcessingAction] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [actionUser, setActionUser] = useState<User | null>(null);
  const [rejectingUser, setRejectingUser] = useState<User | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const fetchUsers = useCallback(async () => {
    try {
      const response = await api.get('/auth/users/');
      setUsers(extractResults<User>(response.data));
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to fetch users'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const filteredUsers = users.filter(u => {
    const matchesFilter = filter === 'all' ? true : u.role === filter;
    const searchLower = searchQuery.toLowerCase();
    const matchesSearch = 
      u.first_name.toLowerCase().includes(searchLower) ||
      u.last_name.toLowerCase().includes(searchLower) ||
      u.email.toLowerCase().includes(searchLower) ||
      (u.phone_number && u.phone_number.includes(searchLower));
    
    return matchesFilter && matchesSearch;
  });

  const getRoleBadgeClasses = (role: string) => {
    switch (role) {
      case 'restaurant_owner': 
        return 'border-[#ffb59d] bg-[#ffb59d]/10 text-[#ffb59d]';
      case 'delivery_partner': 
        return 'border-[#c6c4dc] bg-[#c6c4dc]/10 text-[#c6c4dc]';
      case 'admin':
        return 'border-[#ba1a1a] bg-[#ba1a1a]/10 text-[#ba1a1a]';
      default: 
        return 'border-[#4fdbcc] bg-[#4fdbcc]/10 text-[#4fdbcc]';
    }
  };

  const handleReview = async (userId: number, decision: 'approved' | 'rejected', reason = '') => {
    setProcessingId(userId);
    if (decision === 'rejected' && !reason.trim()) {
      setProcessingId(null);
      return;
    }

    try {
      await api.post(`/auth/users/${userId}/review/`, {
        decision,
        rejection_reason: reason,
      });
      await fetchUsers();
      setRejectingUser(null);
      setRejectionReason('');
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to ${decision} user`));
    } finally {
      setProcessingId(null);
    }
  };

  const handleUserAction = async (user: User, action: 'activate' | 'deactivate' | 'delete') => {
    setProcessingId(user.id);
    setProcessingAction(action);
    setActionError('');
    setActionNotice('');
    setError('');
    try {
      const response = await api.post(`/auth/users/${user.id}/action/`, { action });
      setUsers((current) => {
        if (action === 'delete' && response.status === 204) {
          return current.filter((item) => item.id !== user.id);
        }
        return current.map((item) => (item.id === user.id ? response.data : item));
      });
      if (action === 'delete' && response.status !== 204) {
        setActionUser(response.data);
        setActionNotice(response.data?.detail || 'The user has protected records, so the account was blocked instead.');
        return;
      }
      setActionUser(null);
      setError('');
    } catch (err) {
      const canFallbackToPatch =
        action !== 'delete' &&
        axios.isAxiosError(err) &&
        [404, 405].includes(err.response?.status || 0);

      if (canFallbackToPatch) {
        try {
          const response = await api.patch(`/auth/users/${user.id}/`, {
            is_active: action === 'activate',
          });
          setUsers((current) => current.map((item) => (item.id === user.id ? response.data : item)));
          setActionUser(null);
          return;
        } catch (fallbackErr) {
          setActionError(getApiErrorMessage(fallbackErr, `Could not ${action === 'activate' ? 'reactivate' : 'block'} this user.`));
          return;
        }
      }

      const canFallbackToBlock =
        action === 'delete' &&
        axios.isAxiosError(err) &&
        [404, 405, 409, 500].includes(err.response?.status || 0);

      if (canFallbackToBlock) {
        try {
          const response = await api.patch(`/auth/users/${user.id}/`, { is_active: false });
          setUsers((current) => current.map((item) => (item.id === user.id ? response.data : item)));
          setActionUser(response.data);
          setActionNotice('Permanent delete was not available for this user, so the account was blocked instead.');
          return;
        } catch (fallbackErr) {
          setActionError(getApiErrorMessage(fallbackErr, 'Could not block this user after delete failed.'));
          return;
        }
      }

      setActionError(getApiErrorMessage(err, `Could not ${action === 'delete' ? 'delete' : action === 'activate' ? 'reactivate' : 'block'} this user.`));
    } finally {
      setProcessingId(null);
      setProcessingAction('');
    }
  };

  if (loading) return <div className="p-xl text-[#8e8e93]">Loading users...</div>;

  return (
    <div className="w-full">
      {/* Header */}
      <header className="flex justify-between items-end mb-xl">
        <div>
          <h2 className="font-display-lg text-display-lg text-white mb-sm">User Management</h2>
          <p className="font-body-lg text-body-lg text-[#8e8e93]">Manage platform access, roles, and administrative privileges.</p>
        </div>
        <button className="bg-primary-container text-white py-sm px-lg rounded-xl font-body-md text-body-md flex items-center gap-sm hover:scale-[1.02] active:scale-95 transition-transform shadow-[0_4px_20px_rgba(255,107,53,0.2)]">
          <span className="material-symbols-outlined">add</span>
          Invite User
        </button>
      </header>

      {error ? (
        <div className="mb-md p-md bg-error/10 border border-error/20 text-error rounded-xl">
          {error}
        </div>
      ) : null}

      {/* Controls Bar */}
      <div className="flex items-center justify-between mb-lg bg-white/5 p-md rounded-xl border border-white/5 shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
        <div className="flex gap-md">
          {['all', 'customer', 'restaurant_owner', 'delivery_partner'].map(f => {
            const isActive = filter === f;
            const label = f === 'all' ? 'ALL USERS' : f === 'restaurant_owner' ? 'OWNERS' : f === 'delivery_partner' ? 'DELIVERY' : 'CUSTOMERS';
            return (
              <button
                key={f}
                className={`px-md py-xs rounded-full font-label-caps text-label-caps tracking-wider transition-colors ${
                  isActive 
                    ? 'bg-primary-container text-white' 
                    : 'bg-[#222225] text-[#8e8e93] hover:text-white'
                }`}
                onClick={() => setFilter(f)}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="relative w-72">
          <span className="material-symbols-outlined absolute left-sm top-1/2 -translate-y-1/2 text-[#8e8e93]">search</span>
          <input 
            className="w-full bg-[#222225] border border-white/10 rounded-lg py-sm pl-xl pr-md text-white font-body-sm text-body-sm focus:outline-none focus:border-primary-container focus:ring-1 focus:ring-primary-container transition-all placeholder:text-[#8e8e93]" 
            placeholder="Search users by name, email..." 
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Table Container */}
      <div className="glass-card rounded-xl border border-white/5 overflow-hidden shadow-[0_4px_20px_rgba(0,0,0,0.12)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#222225]/50 border-b border-white/5">
                <th className="py-md px-lg font-label-caps text-label-caps text-[#8e8e93] tracking-wider w-1/3">USER</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-[#8e8e93] tracking-wider">ROLE</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-[#8e8e93] tracking-wider">CONTACT</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-[#8e8e93] tracking-wider">JOINED DATE</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-[#8e8e93] tracking-wider">STATUS</th>
                <th className="py-md px-lg font-label-caps text-label-caps text-[#8e8e93] tracking-wider text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredUsers.map(user => {
                const requiresApproval = user.approval_required && user.role !== 'customer';
                const isPending = requiresApproval && user.verification_status !== 'approved';
                const statusColor = isPending ? 'bg-error shadow-[0_0_8px_rgba(186,26,26,0.6)]' : user.is_active ? 'bg-[#00ac9f] shadow-[0_0_8px_rgba(0,172,159,0.6)]' : 'bg-[#5d5c71]';
                const statusText = isPending ? (user.verification_status || 'Pending') : user.is_active ? 'Active' : 'Inactive';

                return (
                  <tr key={user.id} className="hover:bg-white/5 transition-colors group">
                    <td className="py-md px-lg">
                      <div className="flex items-center gap-md">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#222225] flex items-center justify-center text-white border border-white/10">
                          {user.first_name?.[0] || <span className="material-symbols-outlined text-[#8e8e93]">person</span>}
                        </div>
                        <div>
                          <p className="font-body-md text-body-md font-bold text-white group-hover:text-primary-container transition-colors">
                            {user.first_name} {user.last_name}
                          </p>
                          <p className="font-data-mono text-data-mono text-[#8e8e93] text-sm">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-md px-lg">
                      <span className={`inline-flex items-center px-sm py-xs rounded-full border font-label-caps text-[10px] uppercase ${getRoleBadgeClasses(user.role)}`}>
                        {user.role.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-md px-lg font-data-mono text-data-mono text-[#8e8e93]">
                        {user.phone_number || '-'}
                    </td>
                    <td className="py-md px-lg font-data-mono text-data-mono text-[#8e8e93]">
                        {new Date(user.date_joined).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                    </td>
                    <td className="py-md px-lg">
                      <div className="flex items-center gap-xs">
                        <div className={`w-2 h-2 rounded-full ${statusColor}`}></div>
                        <span className="font-body-sm text-body-sm text-[#8e8e93] capitalize">{statusText}</span>
                      </div>
                    </td>
                    <td className="py-md px-lg text-right">
                      {requiresApproval && user.verification_status !== 'approved' ? (
                        <div className="flex justify-end gap-sm">
                          <button
                            className="bg-[#00ac9f]/20 hover:bg-[#00ac9f]/30 text-[#00ac9f] border border-[#00ac9f]/30 px-sm py-xs rounded-lg font-body-sm transition-colors disabled:opacity-50"
                            disabled={processingId === user.id}
                            onClick={() => void handleReview(user.id, 'approved')}
                          >
                            Approve
                          </button>
                          <button
                            className="bg-error/20 hover:bg-error/30 text-error border border-error/30 px-sm py-xs rounded-lg font-body-sm transition-colors disabled:opacity-50"
                            disabled={processingId === user.id}
                            onClick={() => {
                              setRejectingUser(user);
                              setRejectionReason('');
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="text-[#8e8e93] hover:text-white transition-colors"
                          onClick={() => {
                            setActionUser(user);
                            setActionError('');
                            setActionNotice('');
                          }}
                          aria-label={`Open actions for ${user.email}`}
                        >
                          <span className="material-symbols-outlined">more_vert</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredUsers.length === 0 && (
            <div className="p-xl text-center text-[#8e8e93] font-body-md">
              <span className="material-symbols-outlined text-[48px] mb-sm opacity-50">search_off</span>
              <p>No users found matching your criteria.</p>
            </div>
          )}
        </div>
      </div>
      {rejectingUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-md" role="dialog" aria-modal="true" aria-labelledby="reject-user-title">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#222225] p-lg shadow-[0_12px_32px_rgba(0,0,0,0.32)]">
            <h3 id="reject-user-title" className="font-headline-sm text-headline-sm text-white">Reject verification</h3>
            <p className="mt-sm font-body-sm text-body-sm text-[#8e8e93]">
              Add a clear reason for {rejectingUser.email}. The user will see this message.
            </p>
            <textarea
              className="mt-md min-h-[120px] w-full rounded-lg border border-white/10 bg-[#16161a] p-md text-white outline-none focus:border-primary-container"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="Reason for rejection"
            />
            <div className="mt-md flex justify-end gap-sm">
              <button
                className="rounded-lg border border-white/10 px-md py-sm text-[#c6c4dc] hover:bg-white/5"
                onClick={() => {
                  setRejectingUser(null);
                  setRejectionReason('');
                }}
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-error px-md py-sm text-white disabled:opacity-50"
                disabled={!rejectionReason.trim() || processingId === rejectingUser.id}
                onClick={() => void handleReview(rejectingUser.id, 'rejected', rejectionReason)}
              >
                {processingId === rejectingUser.id ? 'Rejecting...' : 'Reject User'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {actionUser ? (
        <AdminActionDialog
          title={actionUser.email}
          description="Use block first for suspicious accounts. Delete is permanent and may be unavailable when orders, restaurants, or payment records need to stay in the audit trail."
          error={actionError}
          notice={actionNotice}
          processingLabel={processingId === actionUser.id ? `${processingAction === 'delete' ? 'Deleting' : processingAction === 'activate' ? 'Reactivating' : 'Blocking'} user...` : ''}
          onClose={() => {
            setActionUser(null);
            setActionError('');
            setActionNotice('');
          }}
          actions={[
            actionUser.is_active
              ? {
                  label: 'Block user',
                  description: 'Recommended for scams or abuse. The user cannot log in, but records remain intact.',
                  icon: 'block',
                  tone: 'danger',
                  disabled: processingId === actionUser.id || actionUser.id === currentUser?.id,
                  onClick: () => void handleUserAction(actionUser, 'deactivate'),
                }
              : {
                  label: 'Reactivate user',
                  description: 'Restore login access for this account.',
                  icon: 'check_circle',
                  tone: 'success',
                  disabled: processingId === actionUser.id,
                  onClick: () => void handleUserAction(actionUser, 'activate'),
                },
            {
              label: 'Delete user permanently',
              description: 'Use only for test or spam accounts with no protected business history.',
              icon: 'delete',
              tone: 'danger',
              confirmLabel: 'Click again to permanently delete',
              disabled: processingId === actionUser.id || actionUser.id === currentUser?.id || actionUser.role === 'admin',
              onClick: () => void handleUserAction(actionUser, 'delete'),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
