'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Users,
  Search,
  Ban,
  CheckCircle,
  Eye,
  RefreshCw,
  ArrowLeft,
  ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminService, AdminUserListItem } from '@/services/admin.service';

function formatBillingInterval(cycle?: string | null, hasSub?: boolean): string {
  if (!hasSub) return 'N/A';
  if (cycle === 'MONTHLY') return 'Monthly';
  if (cycle === 'YEARLY') return 'Annual';
  return 'N/A';
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function AdminUsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });

  // Status Modal
  const [statusModalUser, setStatusModalUser] = useState<AdminUserListItem | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  const fetchUsers = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        setError(null);
        const res = await adminService.listUsers({
          search: activeSearch || undefined,
          role: roleFilter || undefined,
          status: statusFilter !== '' ? statusFilter : undefined,
          plan: planFilter || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          sort: sortOrder,
          page,
          limit: 20
        });
        setUsers(res.users);
        setPagination(res.pagination);
      } catch (err: any) {
        setError(err.message || 'Failed to load user directory.');
      } finally {
        setLoading(false);
      }
    },
    [activeSearch, roleFilter, statusFilter, planFilter, dateFrom, dateTo, sortOrder]
  );

  useEffect(() => {
    fetchUsers(1);
  }, [fetchUsers]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(search);
  };

  const resetFilters = () => {
    setSearch('');
    setActiveSearch('');
    setRoleFilter('');
    setStatusFilter('');
    setPlanFilter('');
    setDateFrom('');
    setDateTo('');
    setSortOrder('newest');
  };

  const handleToggleStatus = async () => {
    if (!statusModalUser) return;

    try {
      setStatusSubmitting(true);
      const newStatus = !statusModalUser.isActive;
      await adminService.updateUserStatus(statusModalUser.id, newStatus, statusReason);
      setStatusModalUser(null);
      setStatusReason('');
      fetchUsers(pagination.page);
    } catch (err: any) {
      alert(err.message || 'Failed to update user status');
    } finally {
      setStatusSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-charcoal-800 pb-6">
        <div>
          <div className="flex items-center space-x-2 text-[11px] text-charcoal-400 mb-2">
            <Link href="/admin/dashboard" className="hover:text-white inline-flex items-center space-x-1">
              <ArrowLeft className="w-3 h-3" />
              <span>Super Admin</span>
            </Link>
            <ChevronRight className="w-3 h-3 text-charcoal-600" />
            <span className="text-brand-accent font-semibold">User Directory</span>
          </div>
          <div className="flex items-center space-x-2">
            <Badge variant="brand" className="bg-brand-500/20 text-brand-200 border-brand-500/30 text-[10px] uppercase font-bold">
              All Registered Accounts
            </Badge>
            <span className="text-charcoal-600">&bull;</span>
            <span className="text-xs text-charcoal-300 font-semibold">
              Total: {pagination.total.toLocaleString('en-IN')} registered users
            </span>
          </div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-white tracking-tight mt-1">
            User Directory &amp; Accounts
          </h1>
          <p className="mt-1 text-xs text-charcoal-400">
            Click any registered account to inspect contacts, events, invitations, RSVPs, subscription history, and activity timeline.
          </p>
        </div>

        <Button
          onClick={() => fetchUsers(pagination.page)}
          variant="outline"
          size="sm"
          className="border-charcoal-800 text-charcoal-200 hover:text-white hover:bg-charcoal-800 text-xs space-x-1.5 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Filters & Search */}
      <div className="p-4 rounded-2xl bg-charcoal-900/50 border border-charcoal-800 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center space-x-2 max-w-md">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email..."
                className="w-full text-xs rounded-xl bg-charcoal-900 border border-charcoal-700 pl-9 pr-3 py-2 text-white placeholder-charcoal-400 focus:outline-hidden focus:border-brand-500"
              />
            </div>
            <Button type="submit" size="sm" className="bg-charcoal-800 text-white text-xs hover:bg-charcoal-700">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
            >
              <option value="" className="bg-charcoal-900 text-charcoal-100">All Roles</option>
              <option value="HOST" className="bg-charcoal-900 text-charcoal-100">Host</option>
              <option value="SUPER_ADMIN" className="bg-charcoal-900 text-charcoal-100">Super Admin</option>
            </select>

            <select
              aria-label="Filter by account status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
            >
              <option value="" className="bg-charcoal-900 text-charcoal-100">All Statuses</option>
              <option value="true" className="bg-charcoal-900 text-charcoal-100">Active</option>
              <option value="false" className="bg-charcoal-900 text-charcoal-100">Inactive / Suspended</option>
            </select>

            <select
              aria-label="Filter by subscription plan"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
            >
              <option value="" className="bg-charcoal-900 text-charcoal-100">All Plans</option>
              <option value="PERSONAL" className="bg-charcoal-900 text-charcoal-100">Personal</option>
              <option value="FAMILY" className="bg-charcoal-900 text-charcoal-100">Family</option>
              <option value="FAMILY_PLUS" className="bg-charcoal-900 text-charcoal-100">Family Plus</option>
              <option value="NONE" className="bg-charcoal-900 text-charcoal-100">No Plan</option>
            </select>

            <select
              aria-label="Sort registrations"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
            >
              <option value="newest" className="bg-charcoal-900 text-charcoal-100">Newest Registration</option>
              <option value="oldest" className="bg-charcoal-900 text-charcoal-100">Oldest Registration</option>
            </select>
          </div>
        </div>

        {/* Date range filters */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-2 border-t border-charcoal-800/70">
          <div className="flex items-center space-x-2">
            <label htmlFor="reg-from" className="text-charcoal-400">Registered From:</label>
            <input
              id="reg-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-2.5 py-1.5 text-xs text-charcoal-200 [color-scheme:dark]"
            />
          </div>
          <div className="flex items-center space-x-2">
            <label htmlFor="reg-to" className="text-charcoal-400">To:</label>
            <input
              id="reg-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-2.5 py-1.5 text-xs text-charcoal-200 [color-scheme:dark]"
            />
          </div>
          {(activeSearch || roleFilter || statusFilter || planFilter || dateFrom || dateTo || sortOrder !== 'newest') && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-brand-accent hover:text-white underline ml-auto"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-950/30 border border-red-800 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Users Table */}
      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden shadow-lg">
        {loading ? (
          <div className="py-20 text-center text-xs text-charcoal-400 animate-pulse">
            Loading registered user accounts...
          </div>
        ) : users.length === 0 ? (
          <div className="py-20 text-center space-y-2 text-charcoal-400">
            <Users className="w-8 h-8 mx-auto text-charcoal-600" />
            <p className="text-sm font-medium text-charcoal-300">No users match your filters.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                    <th className="py-3.5 px-5">User</th>
                    <th className="py-3.5 px-3">Role</th>
                    <th className="py-3.5 px-3">Registration Date</th>
                    <th className="py-3.5 px-3">Account Status</th>
                    <th className="py-3.5 px-3">Subscription</th>
                    <th className="py-3.5 px-3">Billing Interval</th>
                    <th className="py-3.5 px-3 text-center">Contacts</th>
                    <th className="py-3.5 px-3 text-center">Events</th>
                    <th className="py-3.5 px-3">Last Activity</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-800/80 text-xs text-charcoal-200">
                  {users.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => router.push(`/admin/users/${u.id}`)}
                      className="hover:bg-charcoal-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-white">
                          {u.name || 'Incomplete Profile'}
                        </div>
                        <div className="font-mono text-charcoal-400 text-[11px] mt-0.5">
                          {u.email || u.mobile || u.id}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {u.role === 'SUPER_ADMIN' ? (
                          <Badge variant="brand" className="bg-brand-500/20 text-brand-200 border-brand-500/30 text-[10px] uppercase font-bold">
                            Super Admin
                          </Badge>
                        ) : (
                          <span className="text-charcoal-300">Host</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-charcoal-300 whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <Badge
                          variant={u.isActive ? 'success' : 'danger'}
                          className="text-[10px] uppercase font-semibold"
                        >
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <Badge
                          variant={
                            u.effectiveSubscriptionStatus === 'ACTIVE'
                              ? 'success'
                              : u.subscription?.plan
                              ? 'default'
                              : 'danger'
                          }
                          className="text-[10px] uppercase font-bold"
                        >
                          {u.subscription?.plan?.name || 'No Plan'}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-3 text-charcoal-300 whitespace-nowrap">
                        {formatBillingInterval(u.subscription?.billingCycle, Boolean(u.subscription))}
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-semibold text-white">
                        {u._count.guests}
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-semibold text-white">
                        {u._count.events}
                      </td>

                      <td className="py-3.5 px-3 text-charcoal-300 whitespace-nowrap">
                        {formatDate(u.lastActivityAt || u.updatedAt || u.createdAt)}
                      </td>

                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap space-x-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link href={`/admin/users/${u.id}`}>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-charcoal-700 text-charcoal-200 hover:text-white text-xs px-2.5 py-1 h-auto"
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            <span>View Details</span>
                          </Button>
                        </Link>

                        {u.role !== 'SUPER_ADMIN' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setStatusModalUser(u)}
                            className={`text-xs px-2.5 py-1 h-auto border-charcoal-700 ${
                              u.isActive ? 'text-red-400 hover:bg-red-950/40' : 'text-emerald-400 hover:bg-emerald-950/40'
                            }`}
                          >
                            {u.isActive ? 'Suspend' : 'Reactivate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-charcoal-800/80">
              {users.map((u) => (
                <div key={u.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/admin/users/${u.id}`} className="min-w-0">
                      <div className="font-semibold text-white text-sm truncate">
                        {u.name || 'Incomplete Profile'}
                      </div>
                      <div className="font-mono text-charcoal-400 text-xs truncate">
                        {u.email || u.mobile || u.id}
                      </div>
                    </Link>
                    <Badge variant={u.isActive ? 'success' : 'danger'} className="text-[10px] uppercase shrink-0">
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-charcoal-300 bg-charcoal-800/30 p-2.5 rounded-xl">
                    <div>
                      Role: <strong className="text-white">{u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Host'}</strong>
                    </div>
                    <div>
                      Plan: <strong className="text-white">{u.subscription?.plan?.name || 'No Plan'}</strong>
                    </div>
                    <div>
                      Interval:{' '}
                      <strong className="text-white">
                        {formatBillingInterval(u.subscription?.billingCycle, Boolean(u.subscription))}
                      </strong>
                    </div>
                    <div>
                      Contacts / Events:{' '}
                      <strong className="text-white">
                        {u._count.guests} / {u._count.events}
                      </strong>
                    </div>
                    <div>
                      Joined: <strong>{formatDate(u.createdAt)}</strong>
                    </div>
                    <div>
                      Last Activity: <strong>{formatDate(u.lastActivityAt || u.updatedAt)}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link href={`/admin/users/${u.id}`} className="flex-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full border-charcoal-700 text-charcoal-200 hover:text-white text-xs"
                      >
                        <Eye className="w-3.5 h-3.5 mr-1.5" />
                        <span>View Details</span>
                      </Button>
                    </Link>
                    {u.role !== 'SUPER_ADMIN' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setStatusModalUser(u)}
                        className={`text-xs border-charcoal-700 ${
                          u.isActive ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {u.isActive ? 'Suspend' : 'Reactivate'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
        <div className="py-3 px-5 border-t border-charcoal-800 bg-charcoal-900/80 flex items-center justify-between text-xs text-charcoal-400">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
          </span>
          <div className="space-x-2">
            <Button
              size="sm"
              variant="outline"
              disabled={pagination.page <= 1 || loading}
              onClick={() => fetchUsers(pagination.page - 1)}
              className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => fetchUsers(pagination.page + 1)}
              className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* Suspend / Reactivate Confirmation Modal */}
      {statusModalUser && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-charcoal-900 rounded-3xl max-w-md w-full p-6 border border-charcoal-800 text-white shadow-2xl space-y-4">
            <div className="flex items-center space-x-2.5 pb-3 border-b border-charcoal-800">
              <div
                className={`w-9 h-9 rounded-2xl flex items-center justify-center ${
                  statusModalUser.isActive ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                }`}
              >
                {statusModalUser.isActive ? <Ban className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
              </div>
              <h3 className="font-display font-bold text-lg text-white">
                {statusModalUser.isActive ? 'Suspend User Account' : 'Reactivate User Account'}
              </h3>
            </div>

            <p className="text-xs text-charcoal-300 leading-relaxed">
              {statusModalUser.isActive
                ? `Are you sure you want to suspend ${statusModalUser.email || statusModalUser.mobile || statusModalUser.name}?`
                : `Are you sure you want to reactivate ${statusModalUser.email || statusModalUser.mobile || statusModalUser.name}?`}
            </p>

            <div>
              <label className="block text-xs font-semibold text-charcoal-400 mb-1">
                Reason for Audit Log (Required)
              </label>
              <textarea
                required
                rows={3}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Provide rationale for account status adjustment..."
                className="w-full text-xs rounded-xl bg-charcoal-800 border border-charcoal-700 p-2.5 text-white placeholder-charcoal-500 focus:outline-hidden focus:border-brand-500"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStatusModalUser(null)}
                disabled={statusSubmitting}
                className="border-charcoal-800 text-charcoal-200 text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={statusSubmitting || !statusReason.trim()}
                onClick={handleToggleStatus}
                className={`text-xs text-white ${
                  statusModalUser.isActive ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {statusSubmitting
                  ? 'Updating...'
                  : statusModalUser.isActive
                  ? 'Confirm Suspension'
                  : 'Confirm Reactivation'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
