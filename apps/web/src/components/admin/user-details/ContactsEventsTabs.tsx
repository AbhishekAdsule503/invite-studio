'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Search, Eye, X, Users, Calendar, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminService } from '@/services/admin.service';
import { AdminPaginationBar, formatAdminDate, formatAdminDateTime } from './AdminFormatters';

export function UserContactsTab({ userId }: { userId: string }) {
  const [contacts, setContacts] = useState<any[]>([]);
  const [relations, setRelations] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [relationFilter, setRelationFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [selectedContact, setSelectedContact] = useState<any | null>(null);

  const loadContacts = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const res = await adminService.getUserContacts(userId, {
          search: activeSearch || undefined,
          relation: relationFilter || undefined,
          category: categoryFilter || undefined,
          page,
          limit: 20
        });
        setContacts(res.contacts);
        setRelations(res.filters?.relations || []);
        setCategories(res.filters?.categories || []);
        setPagination(res.pagination);
      } finally {
        setLoading(false);
      }
    },
    [userId, activeSearch, relationFilter, categoryFilter]
  );

  useEffect(() => {
    loadContacts(1);
  }, [loadContacts]);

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
              placeholder="Search contacts by name, email or mobile..."
              className="w-full text-xs rounded-xl bg-charcoal-900 border border-charcoal-700 pl-9 pr-3 py-2 text-white placeholder-charcoal-400 focus:outline-hidden focus:border-brand-500"
            />
          </div>
          <Button type="submit" size="sm" className="bg-charcoal-800 text-white text-xs hover:bg-charcoal-700">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-charcoal-400 font-semibold mr-1">
            Saved Contacts: <strong className="text-white">{pagination.total}</strong>
          </span>
          <select
            aria-label="Filter contacts by relationship"
            value={relationFilter}
            onChange={(e) => setRelationFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 text-xs [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-white">All Relationships</option>
            {relations.map((r) => (
              <option key={r} value={r} className="bg-charcoal-900 text-white">
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter contacts by group"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl bg-charcoal-900 border border-charcoal-700 px-3 py-2 text-charcoal-200 text-xs [color-scheme:dark]"
          >
            <option value="" className="bg-charcoal-900 text-white">All Contact Groups</option>
            {categories.map((c) => (
              <option key={c} value={c} className="bg-charcoal-900 text-white">
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading saved contacts...</div>
        ) : contacts.length === 0 ? (
          <div className="py-16 text-center space-y-2 text-charcoal-400">
            <Users className="w-7 h-7 mx-auto text-charcoal-600" />
            <p className="text-xs">This user has no saved contacts matching the current filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                  <th className="py-3 px-5">Contact Name</th>
                  <th className="py-3 px-3">Email</th>
                  <th className="py-3 px-3">Mobile</th>
                  <th className="py-3 px-3">Relationship</th>
                  <th className="py-3 px-3">Group</th>
                  <th className="py-3 px-3">Created</th>
                  <th className="py-3 px-3">Updated</th>
                  <th className="py-3 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-xs text-charcoal-200">
                {contacts.map((c) => (
                  <tr key={c.id} className="hover:bg-charcoal-800/30">
                    <td className="py-3 px-5 font-semibold text-white">{c.fullName}</td>
                    <td className="py-3 px-3 font-mono text-charcoal-300">{c.email || '—'}</td>
                    <td className="py-3 px-3 font-mono text-charcoal-300">{c.whatsappNumber || '—'}</td>
                    <td className="py-3 px-3">{c.relation || '—'}</td>
                    <td className="py-3 px-3">{c.category || '—'}</td>
                    <td className="py-3 px-3 whitespace-nowrap text-charcoal-400">{formatAdminDate(c.createdAt)}</td>
                    <td className="py-3 px-3 whitespace-nowrap text-charcoal-400">{formatAdminDate(c.updatedAt)}</td>
                    <td className="py-3 px-5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedContact(c)}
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
          label="contacts"
          loading={loading}
          onPageChange={loadContacts}
        />
      </div>

      {selectedContact && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-charcoal-900 rounded-3xl max-w-md w-full p-6 border border-charcoal-800 text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-charcoal-800">
              <div>
                <h3 className="font-display font-bold text-lg">{selectedContact.fullName}</h3>
                <p className="text-[11px] font-mono text-charcoal-400">{selectedContact.id}</p>
              </div>
              <button onClick={() => setSelectedContact(null)} className="text-charcoal-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-charcoal-400">Email:</span><span>{selectedContact.email || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Mobile:</span><span className="font-mono">{selectedContact.whatsappNumber || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Relationship:</span><span>{selectedContact.relation || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Contact Group:</span><span>{selectedContact.category || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Address:</span><span>{selectedContact.address || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Event Assignments:</span><span>{selectedContact._count?.eventGuests ?? 0}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Created:</span><span>{formatAdminDateTime(selectedContact.createdAt)}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Updated:</span><span>{formatAdminDateTime(selectedContact.updatedAt)}</span></div>
              {selectedContact.notes && (
                <div className="pt-2 border-t border-charcoal-800">
                  <span className="text-charcoal-400 block mb-1">Notes:</span>
                  <p className="p-2.5 rounded-xl bg-charcoal-800/60 text-charcoal-200">{selectedContact.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function UserEventsTab({ userId }: { userId: string }) {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });

  const loadEvents = useCallback(
    async (page = 1) => {
      try {
        setLoading(true);
        const res = await adminService.getUserEvents(userId, {
          search: activeSearch || undefined,
          page,
          limit: 20
        });
        setEvents(res.events);
        setPagination(res.pagination);
      } finally {
        setLoading(false);
      }
    },
    [userId, activeSearch]
  );

  useEffect(() => {
    loadEvents(1);
  }, [loadEvents]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              placeholder="Search events by name or venue..."
              className="w-full text-xs rounded-xl bg-charcoal-900 border border-charcoal-700 pl-9 pr-3 py-2 text-white placeholder-charcoal-400 focus:outline-hidden focus:border-brand-500"
            />
          </div>
          <Button type="submit" size="sm" className="bg-charcoal-800 text-white text-xs hover:bg-charcoal-700">
            Search
          </Button>
        </form>
        <span className="text-xs text-charcoal-400">
          Total Events: <strong className="text-white">{pagination.total}</strong>
        </span>
      </div>

      <div className="rounded-3xl bg-charcoal-900/60 border border-charcoal-800/80 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-charcoal-400 animate-pulse">Loading events...</div>
        ) : events.length === 0 ? (
          <div className="py-16 text-center space-y-2 text-charcoal-400">
            <Calendar className="w-7 h-7 mx-auto text-charcoal-600" />
            <p className="text-xs">No events created by this user yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-charcoal-800 bg-charcoal-900 text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">
                  <th className="py-3 px-5">Event</th>
                  <th className="py-3 px-3">Date / Created</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-center">Guests</th>
                  <th className="py-3 px-3 text-center">Invites Gen / Sent</th>
                  <th className="py-3 px-3 text-center">Accepted / Declined / Pending</th>
                  <th className="py-3 px-5 text-right">Guest List</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal-800/80 text-xs text-charcoal-200">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-charcoal-800/30">
                    <td className="py-3 px-5">
                      <Link
                        href={`/admin/users/${userId}/events/${ev.id}`}
                        className="font-semibold text-white hover:text-brand-accent transition-colors block"
                      >
                        {ev.name}
                      </Link>
                      <span className="text-[10px] text-charcoal-400 font-mono">
                        {ev.eventType} &bull; {ev.venue}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div>{formatAdminDate(ev.eventDate)}</div>
                      <div className="text-[10px] text-charcoal-400">Created: {formatAdminDate(ev.createdAt)}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge variant={ev.eventStatus === 'UPCOMING' ? 'success' : 'default'} className="text-[10px] uppercase">
                        {ev.eventStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-semibold text-white">
                      {ev.totalGuestsAssigned}
                    </td>
                    <td className="py-3 px-3 text-center font-mono">
                      <span className="text-white">{ev.invitationsGenerated}</span>
                      <span className="text-charcoal-500"> / </span>
                      <span className="text-emerald-400">{ev.invitationsSent}</span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono">
                      <span className="text-emerald-400">{ev.rsvpAccepted}</span>
                      <span className="text-charcoal-500"> / </span>
                      <span className="text-red-400">{ev.rsvpRejected}</span>
                      <span className="text-charcoal-500"> / </span>
                      <span className="text-amber-400">{ev.rsvpPending}</span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <Link href={`/admin/users/${userId}/events/${ev.id}`}>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-charcoal-700 text-charcoal-200 hover:text-white text-xs px-2.5 py-1 h-auto"
                        >
                          <span>Inspect Guests</span>
                          <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      </Link>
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
          label="events"
          loading={loading}
          onPageChange={loadEvents}
        />
      </div>
    </div>
  );
}
