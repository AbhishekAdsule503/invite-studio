'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Search, Eye, X, Mail, CheckCircle2, CreditCard, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminService } from '@/services/admin.service';
import {
  AdminPaginationBar,
  formatAdminCurrency,
  formatAdminDate,
  formatAdminDateTime
} from './AdminFormatters';

export function UserInvitationsTab({ userId }: { userId: string }) {
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [whatsappFilter, setWhatsappFilter] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState('');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [selectedInv, setSelectedInv] = useState<any | null>(null);

  const loadInvitations = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const res = await adminService.getUserInvitations(userId, {
          search: activeSearch || undefined,
          whatsappStatus: whatsappFilter || undefined,
          rsvpStatus: rsvpFilter || undefined,
          page,
          limit: 20
        });
        setInvitations(res.invitations);
        setPagination(res.pagination);
      } finally {
        setLoading(false);
      }
    },
    [userId, activeSearch, whatsappFilter, rsvpFilter]
  );

  useEffect(() => {
    loadInvitations(1);
  }, [loadInvitations]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveSearch(search);
          }}
          className="flex-1 flex items-center space-x-2 max-w-md"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-charcoal-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invitations by event or guest..."
              className="w-full text-xs rounded-xl bg-charcoal-900 border border-charcoal-700 pl-9 pr-3 py-2 text-white placeholder-charcoal-400 focus:outline-hidden focus:border-brand-500"
            />
          </div>
          <Button type="submit" size="sm" className="bg-charcoal-800 text-white text-xs hover:bg-charcoal-700">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by delivery status"
            value={whatsappFilter}
            onChange={(e) => setWhatsappFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 text-xs [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-white">All Delivery States</option>
            <option value="SENT" className="bg-charcoal-900 text-white">Sent</option>
            <option value="PENDING" className="bg-charcoal-900 text-white">Pending</option>
          </select>
          <select
            aria-label="Filter by RSVP status"
            value={rsvpFilter}
            onChange={(e) => setRsvpFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 text-xs [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-white">All RSVP States</option>
            <option value="IN" className="bg-charcoal-900 text-white">Accepted</option>
            <option value="OUT" className="bg-charcoal-900 text-white">Rejected</option>
            <option value="PENDING" className="bg-charcoal-900 text-white">Pending</option>
          </select>
        </div>
      </div>

      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading invitations...</div>
        ) : invitations.length === 0 ? (
          <div className="py-16 text-center space-y-2 text-charcoal-400">
            <Mail className="w-7 h-7 mx-auto text-charcoal-600" />
            <p className="text-xs">No invitations created by this user yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                  <th className="py-3 px-5">Event &amp; Record</th>
                  <th className="py-3 px-3">Recipient Reference</th>
                  <th className="py-3 px-3">Sending Method</th>
                  <th className="py-3 px-3">Delivery / Status</th>
                  <th className="py-3 px-3">Created / Last Sent</th>
                  <th className="py-3 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-xs text-charcoal-200">
                {invitations.map((inv) => (
                  <tr key={inv.id} className="hover:bg-charcoal-800/30">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-white">{inv.event?.name || 'Event'}</div>
                      <div className="font-mono text-[10px] text-charcoal-400">Inv: {inv.id}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-white">{inv.eventGuest?.name || '—'}</div>
                      <div className="font-mono text-[10px] text-charcoal-400">
                        {inv.eventGuest?.email || inv.eventGuest?.whatsappNumber || inv.eventGuestId}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-charcoal-300">{inv.sendingMethod}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge variant={inv.whatsappStatus === 'SENT' ? 'success' : 'default'} className="text-[10px] uppercase">
                        {inv.deliveryStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-charcoal-300">
                      <div>Created: {formatAdminDate(inv.createdAt)}</div>
                      <div className="text-[10px] text-charcoal-400">
                        Sent: {inv.sentAt ? formatAdminDateTime(inv.sentAt) : 'Not marked sent'}
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedInv(inv)}
                        className="border-charcoal-700 text-charcoal-200 hover:text-white text-xs px-2.5 py-1 h-auto"
                      >
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        <span>Inspect</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          label="invitations"
          loading={loading}
          onPageChange={loadInvitations}
        />
      </div>

      {selectedInv && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-charcoal-900 rounded-3xl max-w-md w-full p-6 border border-charcoal-800 text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
              <div>
                <h3 className="font-display font-bold text-lg">Invitation Record Inspection</h3>
                <p className="text-[11px] font-mono text-charcoal-400">{selectedInv.id}</p>
              </div>
              <button onClick={() => setSelectedInv(null)} className="text-charcoal-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-charcoal-400">Event:</span><span className="font-semibold">{selectedInv.event?.name}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Recipient:</span><span>{selectedInv.eventGuest?.name}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Template:</span><span>{selectedInv.template?.title || 'Default'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Method:</span><span>{selectedInv.sendingMethod}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">WhatsApp Status:</span><span>{selectedInv.whatsappStatus}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Last Sent:</span><span>{formatAdminDateTime(selectedInv.sentAt)}</span></div>
              <div className="flex justify-between">
                <span className="text-charcoal-400">RSVP:</span>
                <span>
                  {selectedInv.rsvpResponse
                    ? `${selectedInv.rsvpResponse.status === 'IN' ? 'Accepted' : 'Rejected'} (${selectedInv.rsvpResponse.attendeeCount} attendees)`
                    : 'Not responded'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function UserRsvpTab({ userId }: { userId: string }) {
  const [data, setData] = useState<{ totals: any; eventBreakdown: any[]; responses: any[]; pagination: any } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState('');

  const loadRsvps = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const res = await adminService.getUserRsvps(userId, {
          eventId: selectedEventId || undefined,
          page,
          limit: 25
        });
        setData(res);
      } finally {
        setLoading(false);
      }
    },
    [userId, selectedEventId]
  );

  useEffect(() => {
    loadRsvps(1);
  }, [loadRsvps]);

  if (loading && !data) {
    return <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading RSVP analytics...</div>;
  }

  const totals = data?.totals || { totalInvited: 0, accepted: 0, rejected: 0, notResponded: 0, declaredAttendees: 0 };

  return (
    <div className="space-y-6">
      {/* Aggregate Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
        <div className="p-4 rounded-2xl bg-charcoal-900/60 border border-charcoal-800">
          <span className="text-[10px] uppercase text-charcoal-400 font-semibold block">Total Invited</span>
          <strong className="text-2xl font-display text-white mt-1 block">{totals.totalInvited}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
          <span className="text-[10px] uppercase text-emerald-300 font-semibold block">Accepted</span>
          <strong className="text-2xl font-display text-emerald-400 mt-1 block">{totals.accepted}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20">
          <span className="text-[10px] uppercase text-red-300 font-semibold block">Rejected</span>
          <strong className="text-2xl font-display text-red-400 mt-1 block">{totals.rejected}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
          <span className="text-[10px] uppercase text-amber-300 font-semibold block">Not Responded</span>
          <strong className="text-2xl font-display text-amber-400 mt-1 block">{totals.notResponded}</strong>
        </div>
        <div className="p-4 rounded-2xl bg-brand-500/15 border border-brand-500/30">
          <span className="text-[10px] uppercase text-brand-200 font-semibold block">Declared Attendees</span>
          <strong className="text-2xl font-display text-brand-accent mt-1 block">{totals.declaredAttendees}</strong>
        </div>
      </div>

      {/* Event-wise Attendance Breakdown */}
      {data && data.eventBreakdown.length > 0 && (
        <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-charcoal-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-white">Event-Wise Attendance</h3>
            <select
              aria-label="Select event for guest responses"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-1.5 text-charcoal-200 text-xs [color-scheme:dark]"
            >
              <option value="" className="bg-charcoal-900 text-white">All Events (Guest Responses)</option>
              {data.eventBreakdown.map((ev) => (
                <option key={ev.eventId} value={ev.eventId} className="bg-charcoal-900 text-white">
                  {ev.eventName}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] text-charcoal-400 uppercase">
                  <th className="py-3 px-5">Event</th>
                  <th className="py-3 px-3 text-center">Invited</th>
                  <th className="py-3 px-3 text-center">Accepted</th>
                  <th className="py-3 px-3 text-center">Rejected</th>
                  <th className="py-3 px-3 text-center">Pending</th>
                  <th className="py-3 px-5 text-right">Declared Attendees</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-charcoal-200">
                {data.eventBreakdown.map((ev) => (
                  <tr key={ev.eventId} className="hover:bg-charcoal-800/30">
                    <td className="py-3 px-5 font-semibold text-white">{ev.eventName}</td>
                    <td className="py-3 px-3 text-center font-mono">{ev.totalInvited}</td>
                    <td className="py-3 px-3 text-center font-mono text-emerald-400">{ev.accepted}</td>
                    <td className="py-3 px-3 text-center font-mono text-red-400">{ev.rejected}</td>
                    <td className="py-3 px-3 text-center font-mono text-amber-400">{ev.notResponded}</td>
                    <td className="py-3 px-5 text-right font-mono font-bold text-brand-accent">{ev.declaredAttendees}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Guest-level Responses Table */}
      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-charcoal-800">
          <h3 className="font-display font-bold text-sm text-white">Guest RSVP Responses</h3>
        </div>
        {!data || data.responses.length === 0 ? (
          <div className="py-12 text-center text-xs text-charcoal-400">
            <CheckCircle2 className="w-6 h-6 mx-auto text-charcoal-600 mb-2" />
            No RSVP responses recorded for the selected event filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] text-charcoal-400 uppercase">
                  <th className="py-3 px-5">Guest</th>
                  <th className="py-3 px-3">Event</th>
                  <th className="py-3 px-3">RSVP Status</th>
                  <th className="py-3 px-3 text-center">Declared Attendees</th>
                  <th className="py-3 px-5 text-right">Submitted / Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-charcoal-200">
                {data.responses.map((r) => (
                  <tr key={r.id} className="hover:bg-charcoal-800/30">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-white">{r.eventGuest?.name || 'Guest'}</div>
                      <div className="font-mono text-[10px] text-charcoal-400">
                        {r.eventGuest?.email || r.eventGuest?.whatsappNumber}
                      </div>
                    </td>
                    <td className="py-3 px-3">{r.event?.name}</td>
                    <td className="py-3 px-3">
                      <Badge
                        variant={
                          r.rsvpResponse?.status === 'IN'
                            ? 'success'
                            : r.rsvpResponse?.status === 'OUT'
                            ? 'danger'
                            : 'default'
                        }
                        className="text-[10px] uppercase"
                      >
                        {r.rsvpResponse?.status === 'IN'
                          ? 'Accepted'
                          : r.rsvpResponse?.status === 'OUT'
                          ? 'Rejected'
                          : 'Pending'}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-white">
                      {r.rsvpResponse ? r.rsvpResponse.attendeeCount : '—'}
                    </td>
                    <td className="py-3 px-5 text-right text-charcoal-400 whitespace-nowrap">
                      {r.rsvpResponse ? formatAdminDateTime(r.rsvpResponse.updatedAt || r.rsvpResponse.respondedAt) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <AdminPaginationBar
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            label="responses"
            loading={loading}
            onPageChange={loadRsvps}
          />
        )}
      </div>
    </div>
  );
}

export function UserSubscriptionsPaymentsTab({ userId }: { userId: string }) {
  const [subData, setSubData] = useState<{ currentSubscription: any; history: any[]; pagination: any } | null>(null);
  const [payData, setPayData] = useState<{ payments: any[]; pagination: any } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSubs = useCallback(
    async (page = 1) => {
      const res = await adminService.getUserSubscriptions(userId, { page, limit: 15 });
      setSubData(res);
    },
    [userId]
  );

  const loadPays = useCallback(
    async (page = 1) => {
      const res = await adminService.getUserPayments(userId, { page, limit: 15 });
      setPayData(res);
    },
    [userId]
  );

  useEffect(() => {
    setLoading(true);
    Promise.all([loadSubs(1), loadPays(1)]).finally(() => setLoading(false));
  }, [loadSubs, loadPays]);

  if (loading && !subData) {
    return <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading subscription &amp; payment history...</div>;
  }

  const cur = subData?.currentSubscription;

  return (
    <div className="space-y-6">
      {/* Current Plan Summary */}
      <div className="p-5 rounded-3xl bg-charcoal-900/60 border border-charcoal-800 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-white">Current Subscription Record</h3>
          {cur && (
            <Badge variant={cur.status === 'ACTIVE' && !cur.evaluatedState?.isExpired ? 'success' : 'danger'} className="text-[10px] uppercase">
              {cur.status}
            </Badge>
          )}
        </div>
        {!cur ? (
          <p className="text-xs text-charcoal-400">No active or historical current subscription record assigned.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-charcoal-400 block">Plan</span>
              <strong className="text-white">{cur.plan?.name} ({cur.plan?.code})</strong>
            </div>
            <div>
              <span className="text-charcoal-400 block">Billing Interval</span>
              <strong className="text-white">{cur.billingCycle === 'MONTHLY' ? 'Monthly' : 'Annual'}</strong>
            </div>
            <div>
              <span className="text-charcoal-400 block">Start Date</span>
              <strong className="text-white">{formatAdminDate(cur.startsAt)}</strong>
            </div>
            <div>
              <span className="text-charcoal-400 block">Expiry Date</span>
              <strong className="text-white">{formatAdminDate(cur.expiresAt)}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Payment Transactions */}
      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-charcoal-800 flex items-center space-x-2">
          <CreditCard className="w-4 h-4 text-brand-accent" />
          <h3 className="font-display font-bold text-sm text-white">Verified Payment Transactions</h3>
        </div>
        {!payData || payData.payments.length === 0 ? (
          <div className="py-12 text-center text-xs text-charcoal-400">No payment transactions recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] text-charcoal-400 uppercase">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-3">Plan &amp; Interval</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Order / Payment Ref</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-charcoal-200">
                {payData.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-5 whitespace-nowrap text-charcoal-300">{formatAdminDateTime(p.createdAt)}</td>
                    <td className="py-3 px-3">
                      {p.plan?.name} ({p.billingCycle === 'MONTHLY' ? 'Monthly' : 'Annual'})
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-400">{formatAdminCurrency(p.amount)}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-charcoal-300">
                      <div>Order: {p.orderId}</div>
                      {p.paymentId && <div className="text-[10px] text-charcoal-400">Pay: {p.paymentId}</div>}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <Badge variant={p.status === 'SUCCESS' ? 'success' : 'danger'} className="text-[10px] uppercase">
                        {p.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {payData && (
          <AdminPaginationBar
            page={payData.pagination.page}
            totalPages={payData.pagination.totalPages}
            total={payData.pagination.total}
            label="payments"
            onPageChange={loadPays}
          />
        )}
      </div>

      {/* Subscription History */}
      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-charcoal-800">
          <h3 className="font-display font-bold text-sm text-white">Subscription Lifecycle History</h3>
        </div>
        {!subData || subData.history.length === 0 ? (
          <div className="py-12 text-center text-xs text-charcoal-400">No subscription history entries recorded.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] text-charcoal-400 uppercase">
                  <th className="py-3 px-5">Recorded</th>
                  <th className="py-3 px-3">Plan</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Reason &amp; Notes</th>
                  <th className="py-3 px-5 text-right">Period</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-charcoal-200">
                {subData.history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-5 whitespace-nowrap text-charcoal-300">{formatAdminDateTime(h.createdAt)}</td>
                    <td className="py-3 px-3 font-semibold text-white">{h.plan?.name}</td>
                    <td className="py-3 px-3">
                      <Badge variant={h.status === 'ACTIVE' ? 'success' : 'default'} className="text-[10px] uppercase">
                        {h.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px] text-charcoal-200">{h.reason}</div>
                      {h.notes && <div className="text-[11px] text-charcoal-400">{h.notes}</div>}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap text-charcoal-400">
                      {formatAdminDate(h.startsAt)} &rarr; {formatAdminDate(h.expiresAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {subData && (
          <AdminPaginationBar
            page={subData.pagination.page}
            totalPages={subData.pagination.totalPages}
            total={subData.pagination.total}
            label="history rows"
            onPageChange={loadSubs}
          />
        )}
      </div>
    </div>
  );
}

export function UserActivityTab({ userId }: { userId: string }) {
  const [items, setItems] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 30, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const loadActivity = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const res = await adminService.getUserActivity(userId, { page, limit: 30 });
        setItems(res.items);
        setPagination(res.pagination);
      } finally {
        setLoading(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    loadActivity(1);
  }, [loadActivity]);

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-2xl bg-charcoal-900/50 border border-charcoal-800 text-[11px] text-charcoal-400">
        Timeline entries reflect only recorded database events (`AUDIT_LOG`, `CONSENT_AUDIT`, `SUBSCRIPTION_HISTORY`, `PAYMENT_TRANSACTION`, and domain timestamps). Unrecorded historical actions are never inferred.
      </div>

      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading chronological activity...</div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-xs text-charcoal-400">
            <Clock className="w-6 h-6 mx-auto text-charcoal-600 mb-2" />
            No activity records found for this user.
          </div>
        ) : (
          <div className="divide-y divide-charcoal-800/80">
            {items.map((item) => (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{item.name}</span>
                    <Badge variant="default" className="text-[10px] border-charcoal-700 bg-charcoal-800 text-charcoal-200">
                      {item.source}
                    </Badge>
                    <span className="font-mono text-[10px] text-charcoal-400">{item.action}</span>
                  </div>
                  {item.resourceId && (
                    <div className="font-mono text-[10px] text-charcoal-400">
                      {item.resourceType}: {item.resourceId}
                    </div>
                  )}
                  {item.metadata && Object.keys(item.metadata).length > 0 && (
                    <pre className="text-[10px] font-mono text-charcoal-300 bg-charcoal-800/50 px-2.5 py-1.5 rounded-lg overflow-x-auto max-w-2xl">
                      {JSON.stringify(item.metadata)}
                    </pre>
                  )}
                </div>
                <span className="text-[11px] text-charcoal-400 whitespace-nowrap font-mono">
                  {formatAdminDateTime(item.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          label="events"
          loading={loading}
          onPageChange={loadActivity}
        />
      </div>
    </div>
  );
}
