'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ShieldCheck, Lock, FileText, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { CONSENT_TEXTS } from '@smart-invitation/shared';
import { consentService } from '@/services/consent.service';
import { useAuth } from '@/features/auth/AuthContext';

interface ContactConsentGateProps {
  source?: string;
  reason?: 'MISSING' | 'WITHDRAWN' | 'VERSION_OUTDATED' | 'GRANTED';
  onConsentGranted?: () => void;
  onCancel?: () => void;
  compact?: boolean;
}

export function ContactConsentGate({
  source = 'CONTACT_GATE_SCREEN',
  reason = 'MISSING',
  onConsentGranted,
  onCancel,
  compact = false
}: ContactConsentGateProps) {
  const { refreshUser } = useAuth();
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleAgree = async () => {
    if (!checked || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await consentService.grantConsent('CONTACT_DATA_PROCESSING', source);
      await refreshUser();
      onConsentGranted?.();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data?.error ||
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not save your contact data consent. Please try again.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={compact ? 'w-full' : 'max-w-2xl mx-auto py-4 sm:py-8'}>
      <Card className="border-[#D8B66E]/40 bg-[#FFFDF9] shadow-md overflow-hidden">
        <div className="bg-[#380C19] px-6 py-5 border-b border-[#D8B66E]/30 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#4D1224] border border-[#D8B66E]/50 flex items-center justify-center p-1.5 shrink-0 shadow-sm">
            <Image
              src="/brand/logo.png"
              alt="A Social Toolkit Logo"
              width={40}
              height={28}
              className="object-contain"
            />
          </div>
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E8C97F]">
              <Lock className="w-3.5 h-3.5" />
              Contact Data Permission
            </span>
            <h2 className="text-lg sm:text-xl font-display font-bold text-white">
              Your Privacy Matters
            </h2>
          </div>
        </div>

        <CardContent className="p-6 space-y-5">
          {reason === 'WITHDRAWN' && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Contact permission is currently paused</p>
                <p className="mt-0.5 text-amber-800">
                  You previously withdrew consent for contact data processing. Your stored contacts have not been deleted, and access remains blocked until you explicitly grant permission again.
                </p>
              </div>
            </div>
          )}

          {reason === 'VERSION_OUTDATED' && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Updated Privacy Policy Notice</p>
                <p className="mt-0.5 text-amber-800">
                  Our Contact Data Processing policy version has been updated. Please review and confirm your permission before accessing or importing contacts.
                </p>
              </div>
            </div>
          )}

          <p className="text-sm text-charcoal-700 leading-relaxed">
            Before accessing <strong>My Guests</strong>, importing spreadsheets, selecting contacts from your device, or managing event guest lists, please confirm that you consent to our handling of the contact details you provide.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7DEC9] space-y-1.5">
              <p className="font-semibold text-charcoal-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#7B1E34]" />
                What data is processed
              </p>
              <p className="text-charcoal-600 leading-relaxed">
                Only guest details you explicitly add, upload via Excel/CSV, or pick from your device (full name, WhatsApp number, and optional email, address, or relation).
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7DEC9] space-y-1.5">
              <p className="font-semibold text-charcoal-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                How it is protected
              </p>
              <p className="text-charcoal-600 leading-relaxed">
                Used solely for your event guest lists, invitations, and RSVP tracking. Never sold, shared with advertisers, or used for marketing. Withdraw anytime in Settings.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3 p-4 rounded-xl border border-brand-200 bg-white cursor-pointer hover:border-brand-400 transition-colors">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => {
                setChecked(e.target.checked);
                if (error) setError('');
              }}
              className="mt-0.5 h-4 w-4 rounded border-charcoal-300 text-brand-600 focus:ring-brand-500 shrink-0 cursor-pointer"
            />
            <span className="text-xs sm:text-sm text-charcoal-800 leading-relaxed">
              {CONSENT_TEXTS.CONTACT_CONSENT_LABEL}
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-surface-border">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-700 font-semibold hover:underline"
              >
                Review Privacy Policy
              </Link>
              <span className="text-charcoal-300">•</span>
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-700 font-semibold hover:underline"
              >
                Review Terms &amp; Conditions
              </Link>
            </div>

            <div className="flex items-center gap-2.5 justify-end">
              {onCancel ? (
                <Button type="button" variant="outline" size="sm" onClick={onCancel}>
                  Not Now
                </Button>
              ) : (
                <Link href="/dashboard">
                  <Button type="button" variant="outline" size="sm">
                    Back to Dashboard
                  </Button>
                </Link>
              )}
              <Button
                type="button"
                size="sm"
                disabled={!checked || submitting}
                isLoading={submitting}
                onClick={handleAgree}
              >
                <CheckCircle2 className="w-4 h-4 mr-1.5" />
                Agree &amp; Continue
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
