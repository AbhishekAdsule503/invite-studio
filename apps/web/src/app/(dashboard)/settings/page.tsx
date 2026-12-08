'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  FileText,
  Users,
  Bell,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { consentService, UserConsentStateResponse } from '@/services/consent.service';
import { useAuth } from '@/features/auth/AuthContext';

export default function SettingsPrivacyPage() {
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<UserConsentStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Deletion request form state
  const [deletionScope, setDeletionScope] = useState<'CONTACTS' | 'ACCOUNT'>('CONTACTS');
  const [deletionNotes, setDeletionNotes] = useState('');
  const [submittingDeletion, setSubmittingDeletion] = useState(false);

  const loadConsents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await consentService.getMyConsents();
      setState(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load privacy preferences.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConsents();
  }, [loadConsents]);

  const handleToggleContactConsent = async () => {
    const currentlyGranted = state?.summary?.hasContactConsent === true;
    setError('');
    setSuccessMsg('');
    setActionLoading('CONTACT_DATA_PROCESSING');
    try {
      const updated = currentlyGranted
        ? await consentService.withdrawConsent(
            'CONTACT_DATA_PROCESSING',
            'PRIVACY_SETTINGS',
            'User withdrew contact processing consent from Privacy & Consent Preferences'
          )
        : await consentService.grantConsent('CONTACT_DATA_PROCESSING', 'PRIVACY_SETTINGS');
      setState(updated);
      await refreshUser();
      setSuccessMsg(
        currentlyGranted
          ? 'Contact data processing consent withdrawn. All contact reads, imports, and contact-based processing are now blocked while existing records remain safely preserved.'
          : 'Contact data processing consent granted. You can now manage and import guest contacts.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update contact consent.';
      setError(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleTogglePromotionalConsent = async () => {
    const currentlyGranted = state?.summary?.hasPromotionalConsent === true;
    setError('');
    setSuccessMsg('');
    setActionLoading('PROMOTIONAL_COMMUNICATION');
    try {
      const updated = currentlyGranted
        ? await consentService.withdrawConsent('PROMOTIONAL_COMMUNICATION', 'PRIVACY_SETTINGS')
        : await consentService.grantConsent('PROMOTIONAL_COMMUNICATION', 'PRIVACY_SETTINGS');
      setState(updated);
      await refreshUser();
      setSuccessMsg(
        currentlyGranted
          ? 'You have unsubscribed from promotional updates.'
          : 'Promotional communication preference enabled.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update promotional preference.';
      setError(msg);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmittingDeletion(true);
    try {
      const res = await consentService.submitDeletionRequest(deletionScope, deletionNotes.trim() || undefined);
      setState(res);
      setDeletionNotes('');
      setSuccessMsg(
        `Deletion request submitted (Ticket Reference: ${res.ticketId}). Our team will process this request and follow up via email.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit deletion request.';
      setError(msg);
    } finally {
      setSubmittingDeletion(false);
    }
  };

  const formatTimestamp = (ts?: string | null) => {
    if (!ts) return 'Not recorded';
    return new Date(ts).toLocaleString();
  };

  const privacyRecord = state?.consents?.PRIVACY_POLICY;
  const termsRecord = state?.consents?.TERMS_AND_CONDITIONS;
  const contactRecord = state?.consents?.CONTACT_DATA_PROCESSING;
  const promoRecord = state?.consents?.PROMOTIONAL_COMMUNICATION;
  const declarationRecord = state?.consents?.HOST_GUEST_DATA_DECLARATION;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full border border-brand-200 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            Account &amp; Data Controls
          </span>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-charcoal-900">
            Privacy &amp; Consent Preferences
          </h1>
          <p className="text-sm text-charcoal-500 mt-1">
            Review accepted legal versions, grant or withdraw contact permissions, and request data deletion for {user?.email || 'your account'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/privacy" target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm">
              <FileText className="w-4 h-4 mr-1.5" />
              Privacy Policy
              <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
            </Button>
          </Link>
          <Link href="/terms" target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm">
              <FileText className="w-4 h-4 mr-1.5" />
              Terms &amp; Conditions
              <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading && !state ? (
        <Card className="p-10 text-center text-sm text-charcoal-500">
          <RefreshCw className="w-6 h-6 animate-spin text-brand-600 mx-auto mb-2" />
          Loading your consent records...
        </Card>
      ) : (
        <>
          {/* Consent Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Contact Data Processing Consent */}
            <Card className="p-5 border-[#D8B66E]/40 bg-[#FFFDF9] flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-display font-bold text-base text-charcoal-900">
                        Contact Data Processing
                      </h2>
                      <p className="text-[11px] text-charcoal-500">
                        Required for My Guests, Excel import, device contacts &amp; event guest lists
                      </p>
                    </div>
                  </div>
                  <Badge variant={state?.summary.hasContactConsent ? 'success' : 'warning'}>
                    {state?.summary.hasContactConsent
                      ? 'Active'
                      : state?.summary.contactConsentReason === 'WITHDRAWN'
                      ? 'Withdrawn'
                      : state?.summary.contactConsentReason === 'VERSION_OUTDATED'
                      ? 'Update Needed'
                      : 'Not Granted'}
                  </Badge>
                </div>

                <div className="text-xs text-charcoal-600 bg-[#FAF7F2] rounded-xl p-3 border border-[#E7DEC9] space-y-1">
                  <p>
                    <span className="font-semibold text-charcoal-800">Active Policy Version:</span>{' '}
                    {contactRecord?.policyVersion || state?.versions.CONTACT_DATA_PROCESSING}
                  </p>
                  <p>
                    <span className="font-semibold text-charcoal-800">Granted At:</span>{' '}
                    {formatTimestamp(contactRecord?.grantedAt)}
                  </p>
                  {contactRecord?.withdrawnAt && (
                    <p>
                      <span className="font-semibold text-charcoal-800">Withdrawn At:</span>{' '}
                      {formatTimestamp(contactRecord.withdrawnAt)}
                    </p>
                  )}
                </div>

                <p className="text-xs text-charcoal-500 leading-relaxed">
                  Withdrawing stops all contact reading, import, export, and reminder queries immediately without deleting your stored guest records or affecting billing/events.
                </p>
              </div>

              <Button
                type="button"
                variant={state?.summary.hasContactConsent ? 'outline' : 'primary'}
                size="sm"
                isLoading={actionLoading === 'CONTACT_DATA_PROCESSING'}
                onClick={handleToggleContactConsent}
              >
                {state?.summary.hasContactConsent ? (
                  <>
                    <XCircle className="w-4 h-4 mr-1.5 text-rose-600" />
                    Withdraw Contact Consent
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    {state?.summary.contactConsentReason === 'WITHDRAWN'
                      ? 'Re-grant Contact Consent'
                      : 'Grant Contact Consent'}
                  </>
                )}
              </Button>
            </Card>

            {/* 2. Promotional Communication Consent */}
            <Card className="p-5 border-surface-border bg-surface-card flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-display font-bold text-base text-charcoal-900">
                        Promotional Updates
                      </h2>
                      <p className="text-[11px] text-charcoal-500">
                        Optional product news &amp; celebratory event announcements
                      </p>
                    </div>
                  </div>
                  <Badge variant={state?.summary.hasPromotionalConsent ? 'success' : 'default'}>
                    {state?.summary.hasPromotionalConsent ? 'Subscribed' : 'Opted Out'}
                  </Badge>
                </div>

                <div className="text-xs text-charcoal-600 bg-surface-warm/60 rounded-xl p-3 border border-surface-border space-y-1">
                  <p>
                    <span className="font-semibold text-charcoal-800">Policy Version:</span>{' '}
                    {promoRecord?.policyVersion || state?.versions.PROMOTIONAL_COMMUNICATION}
                  </p>
                  <p>
                    <span className="font-semibold text-charcoal-800">Last Updated:</span>{' '}
                    {formatTimestamp(promoRecord?.updatedAt || promoRecord?.grantedAt || promoRecord?.withdrawnAt)}
                  </p>
                </div>

                <p className="text-xs text-charcoal-500 leading-relaxed">
                  Optional marketing preference. Essential transactional emails (login OTP codes, payment receipts) continue regardless of this setting.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={actionLoading === 'PROMOTIONAL_COMMUNICATION'}
                onClick={handleTogglePromotionalConsent}
              >
                {state?.summary.hasPromotionalConsent ? 'Opt Out of Promotional Emails' : 'Opt In to Promotional Updates'}
              </Button>
            </Card>
          </div>

          {/* Legal Acceptances Summary */}
          <Card className="p-5 border-surface-border bg-surface-card space-y-3">
            <h2 className="font-display font-bold text-base text-charcoal-900">
              Accepted Policies &amp; Host Declarations
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-surface-warm/50 border border-surface-border space-y-1">
                <p className="font-semibold text-charcoal-900">Privacy Policy</p>
                <p className="text-charcoal-600">
                  Status: <strong>{privacyRecord?.status || 'NOT RECORDED'}</strong>
                </p>
                <p className="text-charcoal-500">
                  Version: {privacyRecord?.policyVersion || state?.versions.PRIVACY_POLICY}
                </p>
                <p className="text-charcoal-500">Accepted: {formatTimestamp(privacyRecord?.grantedAt)}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-warm/50 border border-surface-border space-y-1">
                <p className="font-semibold text-charcoal-900">Terms &amp; Conditions</p>
                <p className="text-charcoal-600">
                  Status: <strong>{termsRecord?.status || 'NOT RECORDED'}</strong>
                </p>
                <p className="text-charcoal-500">
                  Version: {termsRecord?.policyVersion || state?.versions.TERMS_AND_CONDITIONS}
                </p>
                <p className="text-charcoal-500">Accepted: {formatTimestamp(termsRecord?.grantedAt)}</p>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-warm/50 border border-surface-border space-y-1">
                <p className="font-semibold text-charcoal-900">Host Guest-Data Declaration</p>
                <p className="text-charcoal-600">
                  Status: <strong>{declarationRecord ? 'CONFIRMED' : 'PENDING FIRST IMPORT'}</strong>
                </p>
                <p className="text-charcoal-500">
                  Version: {declarationRecord?.policyVersion || state?.versions.HOST_GUEST_DATA_DECLARATION}
                </p>
                <p className="text-charcoal-500">
                  Last Confirmed: {formatTimestamp(declarationRecord?.grantedAt)}
                </p>
              </div>
            </div>
          </Card>

          {/* Data Deletion Request */}
          <Card className="p-5 border-rose-200/80 bg-rose-50/20 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-charcoal-900">
                  Request Data Deletion
                </h2>
                <p className="text-xs text-charcoal-600 mt-0.5">
                  Submit a formal request to permanently remove imported guest contacts or delete your entire account. Subscription and invoice records required for statutory tax compliance may be retained securely.
                </p>
              </div>
            </div>

            <form onSubmit={handleDeletionRequest} className="space-y-3">
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="deletionScope"
                    value="CONTACTS"
                    checked={deletionScope === 'CONTACTS'}
                    onChange={() => setDeletionScope('CONTACTS')}
                    className="text-brand-600 focus:ring-brand-500"
                  />
                  <span className="font-medium text-charcoal-800">Delete Imported Guest Contacts Only</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="deletionScope"
                    value="ACCOUNT"
                    checked={deletionScope === 'ACCOUNT'}
                    onChange={() => setDeletionScope('ACCOUNT')}
                    className="text-brand-600 focus:ring-brand-500"
                  />
                  <span className="font-medium text-charcoal-800">Delete Entire Account &amp; Data</span>
                </label>
              </div>

              <textarea
                rows={2}
                placeholder="Optional notes or clarification for our privacy support team..."
                value={deletionNotes}
                onChange={(e) => setDeletionNotes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-surface-border bg-white text-xs text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />

              <Button type="submit" variant="outline" size="sm" isLoading={submittingDeletion}>
                <Trash2 className="w-4 h-4 mr-1.5 text-rose-600" />
                Submit Data Deletion Request
              </Button>
            </form>
          </Card>

          {/* Consent Audit Trail */}
          <Card className="p-5 border-surface-border bg-surface-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-charcoal-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-600" />
                Consent Audit History
              </h2>
              <span className="text-xs text-charcoal-400">Most recent 30 actions</span>
            </div>

            {!state?.auditTrail?.length ? (
              <p className="text-xs text-charcoal-500 py-4">
                No consent history recorded on your account yet.
              </p>
            ) : (
              <div className="overflow-x-auto border border-surface-border rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-warm border-b border-surface-border text-charcoal-600 uppercase font-semibold">
                    <tr>
                      <th className="px-3.5 py-2.5">Timestamp</th>
                      <th className="px-3.5 py-2.5">Category</th>
                      <th className="px-3.5 py-2.5">Action</th>
                      <th className="px-3.5 py-2.5">Version</th>
                      <th className="px-3.5 py-2.5">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border">
                    {state.auditTrail.map((evt) => (
                      <tr key={evt.id} className="hover:bg-surface-warm/40">
                        <td className="px-3.5 py-2 text-charcoal-600 whitespace-nowrap">
                          {new Date(evt.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3.5 py-2 font-medium text-charcoal-900">{evt.consentType}</td>
                        <td className="px-3.5 py-2">
                          <Badge
                            variant={
                              evt.action === 'WITHDRAWN' || evt.action === 'DELETION_REQUESTED'
                                ? 'warning'
                                : 'success'
                            }
                          >
                            {evt.action}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2 text-charcoal-600 font-mono">{evt.policyVersion}</td>
                        <td className="px-3.5 py-2 text-charcoal-500">{evt.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
