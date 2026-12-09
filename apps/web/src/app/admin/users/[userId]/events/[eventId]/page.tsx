'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ChevronRight, Search, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminService } from '@/services/admin.service';
import { AdminPaginationBar, formatAdminDate, formatAdminDateTime } from '@/components/admin/user-details/AdminFormatters';

export default function AdminEventGuestsPage() {
  const params = useParams();
  const userId = String(params?.userId || '');
  const eventId = String(params?.eventId || '');

  const [event, setEvent] = useState<any | null>(null);
  const [summary, setSummary] = useState<any | null>(null);
  const [guests, setGuests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState('');
  const [whatsappFilter, setWhatsappFilter] = useState('');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });

  const loadGuests = useCallback(
    async (page = 1) => {
      if (!eventId) return;
      try {
        setLoading(true);
        setError(null);
        const res = await adminService.getEventGuests(eventId, {
          search: activeSearch || undefined,
          rsvpStatus: rsvpFilter || undefined,
          whatsappStatus: whatsappFilter || undefined,
          page,
          limit: 25
        });
        setEvent(res.event);
        setSummary(res.summary);
        setGuests(res.guests);
        setPagination(res.pagination);
      } catch (err: any) {
        setError(err.message || 'Failed to load event guest list.');
      } finally {
        setLoading(false);
      }
    },
    [eventId, activeSearch, rsvpFilter, whatsappFilter]
  );

  useEffect(() => {
    loadGuests(1);
  }, [loadGuests]);

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-xs text-red-400">{error}</p>
        <Link href={`/admin/users/${userId}`}>
          <Button variant="outline" size="sm" className="border-charcoal-700 text-white">
            Back to User Details
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[11px] text-charcoal-400">
        <Link href="/admin/dashboard" className="hover:text-white inline-flex items-center space-x-1">
          <ArrowLeft className="w-3 h-3" />
          <span>Super Admin</span>
        </Link>
        <ChevronRight className="w-3 h-3 text-charcoal-600" />
        <Link href="/admin/users" className="hover:text-white">
          User Directory
        </Link>
        <ChevronRight className="w-3 h-3 text-charcoal-600" />
        <Link href={`/admin/users/${userId}`} className="hover:text-white">
          User Details
        </Link>
        <ChevronRight className="w-3 h-3 text-charcoal-600" />
        <span className="text-brand-accent font-semibold">Event Guest List</span>
      </nav>

      {/* Event Header */}
      <div className="p-6 rounded-3xl bg-charcoal-900/60 border border-charcoal-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-black text-2xl text-white">
              {event?.name || 'Event Guest List'}
            </h1>
            {event && (
              <p className="text-xs text-charcoal-400 mt-1">
                {event.eventType} &bull; {formatAdminDate(event.eventDate)} &bull; {event.venue}
              </p>
            )}
          </div>
          <Link href={`/admin/users/${userId}`}>
            <Button variant="outline" size="sm" className="border-charcoal-700 text-charcoal-200 text-xs">
              &larr; Back to User
            </Button>
          </Link>
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-center text-xs">
            <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-800">
              <span className="text-[10px] text-charcoal-400 uppercase block">Assigned Guests</span>
              <strong className="text-lg font-display text-white">{summary.totalAssigned}</strong>
            </div>
            <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-800">
              <span className="text-[10px] text-charcoal-400 uppercase block">Invites Gen</span>
              <strong className="text-lg font-display text-white">{summary.invitationsGenerated}</strong>
            </div>
            <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-800">
              <span className="text-[10px] text-charcoal-400 uppercase block">Sent</span>
              <strong className="text-lg font-display text-emerald-400">{summary.invitationsSent}</strong>
            </div>
            <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-800">
              <span className="text-[10px] text-charcoal-400 uppercase block">Accepted</span>
              <strong className="text-lg font-display text-emerald-400">{summary.accepted}</strong>
            </div>
            <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-800">
              <span className="text-[10px] text-charcoal-400 uppercase block">Rejected</span>
              <strong className="text-lg font-display text-red-400">{summary.rejected}</strong>
            </div>
            <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-800">
              <span className="text-[10px] text-charcoal-400 uppercase block">Declared Attendees</span>
              <strong className="text-lg font-display text-brand-accent">{summary.declaredAttendees}</strong>
            </div>
          </div>
        )}

        <div className="p-3 rounded-2xl bg-charcoal-800/40 border border-charcoal-700/60 text-[11px] text-charcoal-300 flex items-center space-x-2">
          <Info className="w-4 h-4 text-brand-accent shrink-0" />
          <span>
            These are event-specific guest assignments (`EventGuest`). The same saved contact may appear across multiple events without duplicating the host&apos;s saved contact limit.
          </span>
        </div>
      </div>

      {/* Filters */}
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
              placeholder="Search event guests by name, email or mobile..."
              className="w-full text-xs rounded-xl bg-charcoal-900 border border-charcoal-700 pl-9 pr-3 py-2 text-white placeholder-charcoal-400 focus:outline-hidden focus:border-brand-500"
            />
          </div>
          <Button type="submit" size="sm" className="bg-charcoal-800 text-white text-xs hover:bg-charcoal-700">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Filter by RSVP status"
            value={rsvpFilter}
            onChange={(e) => setRsvpFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 text-xs [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-white">All RSVP Statuses</option>
            <option value="IN" className="bg-charcoal-900 text-white">Accepted</option>
            <option value="OUT" className="bg-charcoal-900 text-white">Rejected</option>
            <option value="PENDING" className="bg-charcoal-900 text-white">Pending</option>
          </select>
          <select
            aria-label="Filter by invitation delivery status"
            value={whatsappFilter}
            onChange={(e) => setWhatsappFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 text-xs [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-white">All Delivery States</option>
            <option value="SENT" className="bg-charcoal-900 text-white">Sent</option>
            <option value="PENDING" className="bg-charcoal-900 text-white">Pending</option>
          </select>
        </div>
      </div>

      {/* Event Guest List Table */}
      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading event guests...</div>
        ) : guests.length === 0 ? (
          <div className="py-16 text-center text-xs text-charcoal-400">No guests assigned to this event.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                  <th className="py-3 px-5">Guest Name</th>
                  <th className="py-3 px-3">Email &amp; Mobile</th>
                  <th className="py-3 px-3">Relationship</th>
                  <th className="py-3 px-3">Invitation Delivery</th>
                  <th className="py-3 px-3">RSVP Status</th>
                  <th className="py-3 px-3 text-center">Attendees Declared</th>
                  <th className="py-3 px-5 text-right">RSVP Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-charcoal-200">
                {guests.map((g) => {
                  const inv = g.invitation;
                  const rsvp = inv?.rsvpResponse;
                  return (
                    <tr key={g.id} className="hover:bg-charcoal-800/30">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-white">{g.name}</div>
                        {g.guestId && <div className="text-[10px] font-mono text-charcoal-400">Saved Contact Link</div>}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div>{g.email || '—'}</div>
                        <div className="text-charcoal-400">{g.whatsappNumber || '—'}</div>
                      </td>
                      <td className="py-3 px-3">{g.relation || '—'}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {inv ? (
                          <Badge variant={inv.whatsappStatus === 'SENT' ? 'success' : 'default'} className="text-[10px] uppercase">
                            {inv.whatsappStatus}
                          </Badge>
                        ) : (
                          <span className="text-charcoal-500">No Invite</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge
                          variant={rsvp?.status === 'IN' ? 'success' : rsvp?.status === 'OUT' ? 'danger' : 'default'}
                          className="text-[10px] uppercase"
                        >
                          {rsvp?.status === 'IN' ? 'Accepted' : rsvp?.status === 'OUT' ? 'Rejected' : 'Pending'}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-white">
                        {rsvp ? rsvp.attendeeCount : '—'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap text-charcoal-400">
                        {rsvp ? formatAdminDateTime(rsvp.updatedAt || rsvp.respondedAt) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <AdminPaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          label="event guests"
          loading={loading}
          onPageChange={loadGuests}
        />
      </div>
    </div>
  );
}
