'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  Users,
  Calendar,
  Mail,
  CheckCircle2,
  CreditCard,
  Clock,
  LayoutDashboard,
  RefreshCw
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminService, AdminUserOverview } from '@/services/admin.service';
import { formatAdminDate, formatAdminDateTime } from '@/components/admin/user-details/AdminFormatters';
import { UserContactsTab, UserEventsTab } from '@/components/admin/user-details/ContactsEventsTabs';
import {
  UserInvitationsTab,
  UserRsvpTab,
  UserSubscriptionsPaymentsTab,
  UserActivityTab
} from '@/components/admin/user-details/ActivityBillingTabs';

type UserTab = 'overview' | 'contacts' | 'events' | 'invitations' | 'rsvp' | 'billing' | 'activity';

const TABS: Array<{ id: UserTab; label: string; icon: React.ElementType }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'events', label: 'Events', icon: Calendar },
  { id: 'invitations', label: 'Invitations', icon: Mail },
  { id: 'rsvp', label: 'RSVP', icon: CheckCircle2 },
  { id: 'billing', label: 'Subscription & Payments', icon: CreditCard },
  { id: 'activity', label: 'Activity', icon: Clock }
];

export default function AdminUserDetailsPage() {
  const params = useParams();
  const userId = String(params?.userId || '');

  const [user, setUser] = useState<AdminUserOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<UserTab>('overview');

  const loadUser = useCallback(async () => {
    if (!userId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await adminService.getUserDetails(userId);
      setUser(res.user);
    } catch (err: any) {
      setError(err.message || 'Failed to load user details.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  if (loading && !user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-xs text-charcoal-400 animate-pulse">
        Loading user profile and overview...
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-lg font-bold text-white">Unable to Load User</h2>
        <p className="text-xs text-red-400">{error || 'User not found.'}</p>
        <Link href="/admin/users">
          <Button variant="outline" size="sm" className="border-charcoal-700 text-white">
            Back to User Directory
          </Button>
        </Link>
      </div>
    );
  }

  const billingInterval =
    user.subscription?.billingCycle === 'MONTHLY'
      ? 'Monthly'
      : user.subscription?.billingCycle === 'YEARLY'
      ? 'Annual'
      : 'N/A';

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
        <span className="text-brand-accent font-semibold">User Details</span>
      </nav>

      {/* Top User Header */}
      <div className="p-6 rounded-3xl bg-charcoal-900/60 border border-charcoal-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display font-black text-2xl text-white">
              {user.name || 'Incomplete Profile'}
            </h1>
            <Badge variant={user.isActive ? 'success' : 'danger'} className="text-[10px] uppercase">
              {user.isActive ? 'Active' : 'Inactive'}
            </Badge>
            <Badge variant="brand" className="bg-brand-500/20 text-brand-200 border-brand-500/30 text-[10px] uppercase">
              {user.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Host'}
            </Badge>
            <Badge
              variant={user.effectiveSubscription?.effectiveStatus === 'ACTIVE' ? 'success' : 'default'}
              className="text-[10px] uppercase border-charcoal-700"
            >
              {user.subscription?.plan?.name || 'No Plan'}
            </Badge>
          </div>
          <p className="text-xs font-mono text-charcoal-300">
            {user.email || user.mobile || 'No email'} &bull; ID: {user.id}
          </p>
        </div>

        <Button
          onClick={loadUser}
          variant="outline"
          size="sm"
          className="border-charcoal-700 text-charcoal-200 hover:text-white text-xs space-x-1.5 self-start md:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex overflow-x-auto border-b border-charcoal-800 space-x-5 text-xs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 font-semibold border-b-2 flex items-center space-x-2 whitespace-nowrap transition-colors ${
                active
                  ? 'border-brand-accent text-brand-accent'
                  : 'border-transparent text-charcoal-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Panel */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Counts Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-charcoal-900/60 border border-charcoal-800">
              <span className="text-[11px] text-charcoal-400 block">Total Saved Contacts</span>
              <strong className="font-display text-2xl text-white mt-1 block">
                {user.stats?.savedContacts ?? user._count.guests}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-charcoal-900/60 border border-charcoal-800">
              <span className="text-[11px] text-charcoal-400 block">Total Events</span>
              <strong className="font-display text-2xl text-white mt-1 block">
                {user.stats?.events ?? user._count.events}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-charcoal-900/60 border border-charcoal-800">
              <span className="text-[11px] text-charcoal-400 block">Total Invitations</span>
              <strong className="font-display text-2xl text-white mt-1 block">
                {user.stats?.invitations ?? 0}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-charcoal-900/60 border border-charcoal-800">
              <span className="text-[11px] text-charcoal-400 block">Total RSVP Responses</span>
              <strong className="font-display text-2xl text-white mt-1 block">
                {user.stats?.rsvpResponses ?? 0}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Identity & Account Standing */}
            <div className="p-6 rounded-3xl bg-charcoal-900/60 border border-charcoal-800 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-white pb-2 border-b border-charcoal-800">
                Account Overview
              </h2>
              <div className="flex justify-between"><span className="text-charcoal-400">Full Name:</span><span className="text-white font-medium">{user.name || 'Not provided'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Email Address:</span><span className="font-mono text-white">{user.email || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Mobile:</span><span className="font-mono text-charcoal-200">{user.mobile || '—'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">User ID:</span><span className="font-mono text-charcoal-300">{user.id}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Account Role:</span><span className="text-white">{user.role}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Registration Date:</span><span className="text-charcoal-200">{formatAdminDateTime(user.createdAt)}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Account Status:</span><span className={user.isActive ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>{user.isActive ? 'Active' : 'Inactive'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Email Verification:</span><span className={user.emailVerifiedAt ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>{user.emailVerifiedAt ? `Verified (${formatAdminDate(user.emailVerifiedAt)})` : 'Unverified'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Profile Completion:</span><span className={user.isProfileComplete ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>{user.isProfileComplete ? 'Complete' : 'Incomplete'}</span></div>
              <div className="flex justify-between"><span className="text-charcoal-400">Last Activity:</span><span className="text-charcoal-200">{formatAdminDateTime(user.lastActivityAt || user.updatedAt)}</span></div>
            </div>

            {/* Current Subscription Summary */}
            <div className="p-6 rounded-3xl bg-charcoal-900/60 border border-charcoal-800 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-white pb-2 border-b border-charcoal-800">
                Subscription Standing
              </h2>
              {!user.subscription ? (
                <p className="text-charcoal-400 py-4">This user has no active or assigned subscription plan.</p>
              ) : (
                <>
                  <div className="flex justify-between"><span className="text-charcoal-400">Current Subscription:</span><span className="text-white font-semibold">{user.subscription.plan?.name} ({user.subscription.plan?.code})</span></div>
                  <div className="flex justify-between"><span className="text-charcoal-400">Subscription Status:</span><span className="text-white font-semibold">{user.subscription.status}</span></div>
                  <div className="flex justify-between"><span className="text-charcoal-400">Billing Interval:</span><span className="text-white">{billingInterval}</span></div>
                  <div className="flex justify-between"><span className="text-charcoal-400">Start Date:</span><span className="text-charcoal-200">{formatAdminDate(user.subscription.startsAt)}</span></div>
                  <div className="flex justify-between"><span className="text-charcoal-400">Expiry Date:</span><span className="text-charcoal-200">{formatAdminDate(user.subscription.expiresAt)}</span></div>
                  <div className="flex justify-between"><span className="text-charcoal-400">Auto-Renewal:</span><span className="text-charcoal-200">{user.subscription.autoRenew ? 'Enabled' : 'Disabled'}</span></div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'contacts' && <UserContactsTab userId={user.id} />}
      {activeTab === 'events' && <UserEventsTab userId={user.id} />}
      {activeTab === 'invitations' && <UserInvitationsTab userId={user.id} />}
      {activeTab === 'rsvp' && <UserRsvpTab userId={user.id} />}
      {activeTab === 'billing' && <UserSubscriptionsPaymentsTab userId={user.id} />}
      {activeTab === 'activity' && <UserActivityTab userId={user.id} />}
    </div>
  );
}
