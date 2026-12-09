'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Crown,
  Search,
  CreditCard,
  Edit2,
  Eye,
  RefreshCw,
  X,
  ArrowLeft,
  ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminService, AdminPaymentTransactionItem } from '@/services/admin.service';
import { SubscriptionPlan } from '@/services/subscription.service';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatInr(paise?: number | null): string {
  if (paise === null || paise === undefined) return '—';
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

export default function AdminSubscriptionsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'subscriptions' | 'payments'>('subscriptions');
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [payments, setPayments] = useState<AdminPaymentTransactionItem[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [planCodeFilter, setPlanCodeFilter] = useState('');
  const [billingCycleFilter, setBillingCycleFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [subPagination, setSubPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [payPagination, setPayPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [paramsReady, setParamsReady] = useState(false);

  // Manual Adjustment Modal
  const [adjustSub, setAdjustSub] = useState<any | null>(null);
  const [targetPlanId, setTargetPlanId] = useState('');
  const [targetStatus, setTargetStatus] = useState('ACTIVE');
  const [targetExpiresAt, setTargetExpiresAt] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const tab = qs.get('tab');
      const status = qs.get('status');
      const planCode = qs.get('planCode');
      const cycle = qs.get('billingCycle');
      const payStatus = qs.get('paymentStatus');
      if (tab === 'payments') setActiveTab('payments');
      if (status) {
        if (tab === 'payments') setPaymentStatusFilter(status);
        else setStatusFilter(status);
      }
      if (planCode) setPlanCodeFilter(planCode);
      if (cycle) setBillingCycleFilter(cycle);
      if (payStatus) setPaymentStatusFilter(payStatus);
    }
    setParamsReady(true);
  }, []);

  const loadSubscriptions = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const [subsRes, plansRes] = await Promise.all([
          adminService.listSubscriptions({
            search: activeSearch || undefined,
            status: statusFilter || undefined,
            planCode: planCodeFilter || undefined,
            billingCycle: billingCycleFilter || undefined,
            paymentStatus: paymentStatusFilter || undefined,
            page,
            limit: 20
          }),
          adminService.listPlans()
        ]);
        setSubscriptions(subsRes.subscriptions);
        setSubPagination(subsRes.pagination);
        setPlans(plansRes);
      } catch (err: any) {
        alert(err.message || 'Failed to load subscriptions');
      } finally {
        setLoading(false);
      }
    },
    [activeSearch, statusFilter, planCodeFilter, billingCycleFilter, paymentStatusFilter]
  );

  const loadPayments = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const res = await adminService.listPayments({
          page,
          limit: 20,
          status: paymentStatusFilter || undefined,
          search: activeSearch || undefined,
          planCode: planCodeFilter || undefined,
          billingCycle: billingCycleFilter || undefined
        });
        setPayments(res.payments);
        setPayPagination(res.pagination);
      } catch (err: any) {
        alert(err.message || 'Failed to load payments');
      } finally {
        setLoading(false);
      }
    },
    [activeSearch, paymentStatusFilter, planCodeFilter, billingCycleFilter]
  );

  useEffect(() => {
    if (!paramsReady) return;
    if (activeTab === 'subscriptions') {
      loadSubscriptions(1);
    } else {
      loadPayments(1);
    }
  }, [paramsReady, activeTab, loadSubscriptions, loadPayments]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(search);
  };

  const openAdjustModal = (sub: any) => {
    setAdjustSub(sub);
    setTargetPlanId(sub.planId);
    setTargetStatus(sub.status);
    setTargetExpiresAt(new Date(sub.expiresAt).toISOString().split('T')[0]);
    setAdjustReason('');
    setAdjustNotes('');
  };

  const handleManualAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustSub || !adjustReason.trim()) return;

    try {
      setAdjustSubmitting(true);
      await adminService.adjustSubscription(adjustSub.id, {
        planId: targetPlanId,
        status: targetStatus,
        expiresAt: targetExpiresAt ? new Date(targetExpiresAt).toISOString() : undefined,
        reason: adjustReason.trim(),
        notes: adjustNotes.trim() || undefined
      });
      setAdjustSub(null);
      loadSubscriptions(subPagination.page);
    } catch (err: any) {
      alert(err.message || 'Failed to apply adjustment');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-charcoal-800 pb-6">
        <div>
          <div className="flex items-center space-x-2 text-[11px] text-charcoal-400 mb-2">
            <Link href="/admin/dashboard" className="hover:text-white inline-flex items-center space-x-1">
              <ArrowLeft className="w-3 h-3" />
              <span>Super Admin</span>
            </Link>
            <ChevronRight className="w-3 h-3 text-charcoal-600" />
            <span className="text-brand-accent font-semibold">
              {statusFilter === 'ACTIVE_VALID' ? 'Active Subscribers' : 'Subscriptions & Billing'}
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <Badge variant="brand" className="bg-brand-500/20 text-brand-200 border-brand-500/30 text-[10px] uppercase font-bold">
              {statusFilter === 'ACTIVE_VALID' ? 'Valid Paid Active Only' : 'Subscription Monitoring'}
            </Badge>
            <span className="text-charcoal-600">&bull;</span>
            <span className="text-xs text-charcoal-300">
              {activeTab === 'subscriptions'
                ? `${subPagination.total} matching subscribers`
                : `${payPagination.total} payment transactions`}
            </span>
          </div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-white tracking-tight mt-1">
            {statusFilter === 'ACTIVE_VALID' && activeTab === 'subscriptions'
              ? 'Active Subscribers Directory'
              : 'Subscriptions & Verified Payments'}
          </h1>
          <p className="mt-1 text-xs text-charcoal-400">
            Monitor active paid subscribers, billing intervals, Razorpay references, payment logs, and click any subscriber to view full account activity.
          </p>
        </div>

        <Button
          onClick={() => (activeTab === 'subscriptions' ? loadSubscriptions(subPagination.page) : loadPayments(payPagination.page))}
          variant="outline"
          size="sm"
          className="border-charcoal-800 text-charcoal-200 hover:text-white hover:bg-charcoal-800 text-xs space-x-1.5 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-charcoal-800 space-x-6 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('subscriptions')}
          className={`pb-3 font-semibold border-b-2 flex items-center space-x-2 transition-colors ${
            activeTab === 'subscriptions'
              ? 'border-brand-accent text-brand-accent'
              : 'border-transparent text-charcoal-400 hover:text-white'
          }`}
        >
          <Crown className="w-4 h-4" />
          <span>Subscribers ({subPagination.total})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`pb-3 font-semibold border-b-2 flex items-center space-x-2 transition-colors ${
            activeTab === 'payments'
              ? 'border-brand-accent text-brand-accent'
              : 'border-transparent text-charcoal-400 hover:text-white'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Payment Transactions</span>
        </button>
      </div>

      {/* Shared Search & Filter Bar */}
      <div className="p-4 rounded-2xl bg-charcoal-900/50 border border-charcoal-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center space-x-2 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'payments'
                  ? 'Search user, email, order ID or payment ID...'
                  : 'Search subscriber name or email...'
              }
              className="w-full text-xs rounded-xl bg-charcoal-900 border border-charcoal-700 pl-9 pr-3 py-2 text-white placeholder-charcoal-400 focus:outline-hidden focus:border-brand-500"
            />
          </div>
          <Button type="submit" size="sm" className="bg-charcoal-800 text-white text-xs hover:bg-charcoal-700">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by plan"
            value={planCodeFilter}
            onChange={(e) => setPlanCodeFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-charcoal-100">All Plans</option>
            <option value="PERSONAL" className="bg-charcoal-900 text-charcoal-100">Personal</option>
            <option value="FAMILY" className="bg-charcoal-900 text-charcoal-100">Family</option>
            <option value="FAMILY_PLUS" className="bg-charcoal-900 text-charcoal-100">Family Plus</option>
          </select>

          <select
            aria-label="Filter by billing interval"
            value={billingCycleFilter}
            onChange={(e) => setBillingCycleFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-charcoal-100">All Intervals</option>
            <option value="MONTHLY" className="bg-charcoal-900 text-charcoal-100">Monthly</option>
            <option value="YEARLY" className="bg-charcoal-900 text-charcoal-100">Annual</option>
          </select>

          {activeTab === 'subscriptions' && (
            <select
              aria-label="Filter by subscription status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
            >
              <option value="" className="bg-charcoal-900 text-charcoal-100">All Subscription Statuses</option>
              <option value="ACTIVE_VALID" className="bg-charcoal-900 text-charcoal-100">Active &amp; Valid Paid Only</option>
              <option value="ACTIVE" className="bg-charcoal-900 text-charcoal-100">Active (All Rows)</option>
              <option value="CANCELLED" className="bg-charcoal-900 text-charcoal-100">Cancelled</option>
              <option value="EXPIRED" className="bg-charcoal-900 text-charcoal-100">Expired</option>
              <option value="TRIAL" className="bg-charcoal-900 text-charcoal-100">Trial</option>
            </select>
          )}

          <select
            aria-label="Filter by payment status"
            value={paymentStatusFilter}
            onChange={(e) => setPaymentStatusFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 focus:outline-hidden focus:border-brand-500 text-xs cursor-pointer [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-charcoal-100">All Payment Statuses</option>
            <option value="SUCCESS" className="bg-charcoal-900 text-charcoal-100">Success</option>
            <option value="PENDING" className="bg-charcoal-900 text-charcoal-100">Pending</option>
            <option value="FAILED" className="bg-charcoal-900 text-charcoal-100">Failed</option>
            <option value="REFUNDED" className="bg-charcoal-900 text-charcoal-100">Refunded</option>
          </select>
        </div>
      </div>

      {/* TAB 1: Subscriptions Table */}
      {activeTab === 'subscriptions' && (
        <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden shadow-lg">
          {loading ? (
            <div className="py-20 text-center text-xs text-charcoal-400 animate-pulse">
              Loading subscriptions from database...
            </div>
          ) : subscriptions.length === 0 ? (
            <div className="py-20 text-center text-xs text-charcoal-400">
              No subscription records match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                    <th className="py-3.5 px-5">Subscriber</th>
                    <th className="py-3.5 px-3">Plan &amp; Interval</th>
                    <th className="py-3.5 px-3">Amount Paid</th>
                    <th className="py-3.5 px-3">Activated / Period Start</th>
                    <th className="py-3.5 px-3">Next Renewal / Expiry</th>
                    <th className="py-3.5 px-3">Auto-Renew</th>
                    <th className="py-3.5 px-3">Razorpay Reference</th>
                    <th className="py-3.5 px-3">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-800/80 text-xs text-charcoal-200">
                  {subscriptions.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => router.push(`/admin/users/${s.userId}`)}
                      className="hover:bg-charcoal-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-white">{s.user?.name || 'Host'}</div>
                        <div className="font-mono text-charcoal-400 text-[11px] mt-0.5">
                          {s.user?.email || s.user?.mobile || s.userId}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="font-bold text-white block">{s.plan?.name}</span>
                        <span className="text-[10px] font-mono text-charcoal-400">
                          {s.billingCycle === 'MONTHLY' ? 'Monthly' : 'Annual'} &bull; {s.plan?.code}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {s.latestPayment ? (
                          <div>
                            <span className="font-mono font-bold text-emerald-400 block">
                              {formatInr(s.latestPayment.amount)}
                            </span>
                            <span className="text-[10px] text-charcoal-400 uppercase">
                              {s.latestPayment.status}
                            </span>
                          </div>
                        ) : (
                          <span className="text-charcoal-500">No verified payment</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-charcoal-300">
                        <div>Act: {formatDate(s.startsAt)}</div>
                        <div className="text-[10px] text-charcoal-400">
                          Start: {formatDate(s.currentPeriodStartsAt || s.startsAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="text-charcoal-200 font-mono">Exp: {formatDate(s.expiresAt)}</div>
                        <div className="text-[10px] text-charcoal-400">
                          Next: {s.nextRenewalDate ? formatDate(s.nextRenewalDate) : '—'}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className={`text-[11px] font-semibold ${s.autoRenew ? 'text-emerald-400' : 'text-charcoal-400'}`}>
                          {s.autoRenew ? 'Enabled' : 'Off'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 font-mono text-[11px] text-charcoal-300 max-w-[180px] truncate">
                        {s.razorpaySubscriptionId || s.paymentId || s.latestPayment?.paymentId || s.latestPayment?.orderId || '—'}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <Badge
                          variant={
                            s.isCurrentlyValid
                              ? 'success'
                              : s.status === 'TRIAL'
                              ? 'brand'
                              : 'danger'
                          }
                          className="text-[10px] uppercase font-bold"
                        >
                          {s.status}
                        </Badge>
                      </td>

                      <td
                        className="py-3.5 px-5 text-right whitespace-nowrap space-x-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link href={`/admin/users/${s.userId}`}>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-charcoal-700 text-charcoal-200 hover:text-white text-xs px-2.5 py-1 h-auto"
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            <span>View Details</span>
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openAdjustModal(s)}
                          className="border-charcoal-700 text-brand-accent hover:text-white text-xs px-2.5 py-1 h-auto"
                        >
                          <Edit2 className="w-3.5 h-3.5 mr-1" />
                          <span>Adjust</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="py-3 px-5 border-t border-charcoal-800 bg-charcoal-900/80 flex items-center justify-between text-xs text-charcoal-400">
            <span>
              Page {subPagination.page} of {subPagination.totalPages} ({subPagination.total} total)
            </span>
            <div className="space-x-2">
              <Button
                size="sm"
                variant="outline"
                disabled={subPagination.page <= 1 || loading}
                onClick={() => loadSubscriptions(subPagination.page - 1)}
                className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={subPagination.page >= subPagination.totalPages || loading}
                onClick={() => loadSubscriptions(subPagination.page + 1)}
                className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Payment Transactions */}
      {activeTab === 'payments' && (
        <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden shadow-lg">
          {loading ? (
            <div className="py-20 text-center text-xs text-charcoal-400 animate-pulse">
              Loading payment transaction logs...
            </div>
          ) : payments.length === 0 ? (
            <div className="py-20 text-center text-xs text-charcoal-400">
              No payment records match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                    <th className="py-3.5 px-5">Timestamp</th>
                    <th className="py-3.5 px-4">Account</th>
                    <th className="py-3.5 px-4">Plan &amp; Interval</th>
                    <th className="py-3.5 px-4">Amount</th>
                    <th className="py-3.5 px-4">Order / Payment ID</th>
                    <th className="py-3.5 px-5 text-right">Payment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-800/80 text-xs text-charcoal-200">
                  {payments.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => p.user?.id && router.push(`/admin/users/${p.user.id}`)}
                      className={`hover:bg-charcoal-800/40 transition-colors ${p.user?.id ? 'cursor-pointer' : ''}`}
                    >
                      <td className="py-3.5 px-5 text-charcoal-300 whitespace-nowrap">
                        {formatDate(p.createdAt)}{' '}
                        <span className="text-charcoal-500">
                          {new Date(p.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{p.user?.name || 'Host'}</div>
                        <div className="font-mono text-charcoal-400 text-[11px]">
                          {p.user?.email || p.user?.mobile || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-charcoal-100">{p.plan?.name}</span>
                        <span className="font-mono text-charcoal-400 text-[10px] block">
                          {p.plan?.code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-emerald-400 text-sm">
                        {formatInr(p.amount)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-charcoal-300">
                        <div>Order: {p.orderId}</div>
                        {p.paymentId && <div className="text-[10px] text-charcoal-400">Payment: {p.paymentId}</div>}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <Badge
                          variant={p.status === 'SUCCESS' ? 'success' : 'danger'}
                          className="text-[10px] uppercase font-bold"
                        >
                          {p.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="py-3 px-5 border-t border-charcoal-800 bg-charcoal-900/80 flex items-center justify-between text-xs text-charcoal-400">
            <span>
              Page {payPagination.page} of {payPagination.totalPages} ({payPagination.total} records)
            </span>
            <div className="space-x-2">
              <Button
                size="sm"
                variant="outline"
                disabled={payPagination.page <= 1 || loading}
                onClick={() => loadPayments(payPagination.page - 1)}
                className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={payPagination.page >= payPagination.totalPages || loading}
                onClick={() => loadPayments(payPagination.page + 1)}
                className="border-charcoal-800 text-charcoal-200 text-xs px-2.5 py-1 h-auto"
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Subscription Override Modal */}
      {adjustSub && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-charcoal-900 rounded-3xl max-w-md w-full p-6 sm:p-7 border border-charcoal-800 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
              <div>
                <h3 className="font-display font-bold text-lg text-white">Manual Subscription Adjustment</h3>
                <span className="text-xs text-charcoal-400 font-mono">
                  {adjustSub.user?.email || adjustSub.user?.mobile}
                </span>
              </div>
              <button onClick={() => setAdjustSub(null)} className="text-charcoal-400 hover:text-white p-1 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleManualAdjustSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-charcoal-400 font-semibold mb-1">Target Plan</label>
                <select
                  value={targetPlanId}
                  onChange={(e) => setTargetPlanId(e.target.value)}
                  className="w-full rounded-xl bg-charcoal-800 border border-charcoal-700 px-3 py-2 text-white focus:outline-hidden focus:border-brand-500 [color-scheme:dark]"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id} className="bg-charcoal-900 text-white">
                      {p.name} ({p.code}) &mdash; ₹{(p.priceYearly / 100).toLocaleString('en-IN')}/yr
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-charcoal-400 font-semibold mb-1">Subscription Status</label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full rounded-xl bg-charcoal-800 border border-charcoal-700 px-3 py-2 text-white focus:outline-hidden focus:border-brand-500 [color-scheme:dark]"
                >
                  <option value="ACTIVE" className="bg-charcoal-900 text-white">ACTIVE</option>
                  <option value="TRIAL" className="bg-charcoal-900 text-white">TRIAL</option>
                  <option value="EXPIRED" className="bg-charcoal-900 text-white">EXPIRED</option>
                  <option value="CANCELLED" className="bg-charcoal-900 text-white">CANCELLED</option>
                </select>
              </div>

              <div>
                <label className="block text-charcoal-400 font-semibold mb-1">Expiration Date</label>
                <input
                  type="date"
                  value={targetExpiresAt}
                  onChange={(e) => setTargetExpiresAt(e.target.value)}
                  className="w-full rounded-xl bg-charcoal-800 border border-charcoal-700 px-3 py-2 text-white focus:outline-hidden focus:border-brand-500 [color-scheme:dark]"
                />
              </div>

              <div>
                <label className="block text-charcoal-400 font-semibold mb-1">Reason for Audit Trail (Required)</label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Manual bank transfer verification"
                  className="w-full rounded-xl bg-charcoal-800 border border-charcoal-700 px-3 py-2 text-white focus:outline-hidden focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-charcoal-400 font-semibold mb-1">Admin Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="Additional context..."
                  className="w-full rounded-xl bg-charcoal-800 border border-charcoal-700 p-2.5 text-white focus:outline-hidden focus:border-brand-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAdjustSub(null)}
                  disabled={adjustSubmitting}
                  className="border-charcoal-800 text-charcoal-200 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={adjustSubmitting || !adjustReason.trim()}
                  className="bg-brand-600 hover:bg-brand-500 text-white text-xs"
                >
                  {adjustSubmitting ? 'Applying...' : 'Save Adjustment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
