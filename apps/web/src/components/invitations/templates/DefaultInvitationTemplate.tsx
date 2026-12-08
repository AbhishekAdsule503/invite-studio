'use client';

import React from 'react';
import Link from 'next/link';
import {
  Calendar,
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { InvitationTemplateProps } from './types';

export function DefaultInvitationTemplate({
  invitation,
  token,
  rsvpStatus,
  submitted,
  submittingRsvp,
  rsvpFeedback,
  rsvpError,
  companionCount,
  attendeeCount,
  setCompanionCount,
  setAttendeeCount,
  onRsvp,
  onChangeResponse
}: InvitationTemplateProps) {
  const currentAttendees = attendeeCount && attendeeCount > 0
    ? attendeeCount
    : companionCount > 0
      ? companionCount + 1
      : 1;
  const formattedDate = new Date(invitation.eventDate).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const formattedDeadline = new Date(invitation.effectiveDeadline).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  const bannerImage = invitation.coverImageUrl || invitation.template?.previewImageUrl || undefined;

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 my-auto w-full">
      <Card className="w-full max-w-lg shadow-xl border-surface-border overflow-hidden p-0 bg-surface-card">
        {/* Banner Decorative Header */}
        <div className="bg-gradient-to-tr from-brand-900 via-brand-800 to-brand-600 p-8 text-center text-white relative overflow-hidden">
          {bannerImage && (
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bannerImage}
                alt="Card background"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="relative z-10">
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5 text-brand-accent" />
              <span>Personal Celebration Invitation</span>
            </div>

            <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              {invitation.eventName}
            </h1>

            <p className="mt-2 text-sm text-brand-100 font-medium">
              Warmly inviting <span className="font-bold text-white underline decoration-brand-accent decoration-2">{invitation.guestName}</span>
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Personalized Message from Host */}
          {invitation.personalizedMessage && (
            <div className="p-4 rounded-2xl bg-brand-50/60 border border-brand-200/80 text-xs sm:text-sm text-charcoal-800 italic leading-relaxed text-center">
              &ldquo;{invitation.personalizedMessage}&rdquo;
            </div>
          )}

          {/* Event Logistics */}
          <div className="space-y-3.5 p-4 rounded-2xl bg-surface-warm border border-surface-border text-sm text-charcoal-700">
            <div className="flex items-start">
              <Calendar className="w-4 h-4 text-brand-600 mr-2.5 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold text-charcoal-900">{formattedDate}</span>
                {invitation.eventTime && (
                  <p className="text-xs text-charcoal-500 mt-0.5">{invitation.eventTime}</p>
                )}
              </div>
            </div>

            <div className="flex items-start">
              <MapPin className="w-4 h-4 text-brand-600 mr-2.5 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold text-charcoal-900">{invitation.venue}</span>
              </div>
            </div>

            <div className="flex items-start">
              <Clock className="w-4 h-4 text-brand-600 mr-2.5 mt-0.5 shrink-0" />
              <div className="text-xs text-charcoal-500">
                Please submit your response by{' '}
                <span className="font-semibold text-charcoal-800">{formattedDeadline}</span>
              </div>
            </div>
          </div>

          {/* Description if any */}
          {invitation.description && (
            <div className="text-xs text-charcoal-600 leading-relaxed border-l-2 border-brand-400 pl-3">
              {invitation.description}
            </div>
          )}

          {/* Error Banner if RSVP submission fails */}
          {rsvpError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{rsvpError}</span>
            </div>
          )}

          {/* Response Submission Status */}
          {invitation.isDeadlinePassed ? (
            <div className="text-center p-5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <Clock className="w-6 h-6 text-amber-600 mx-auto mb-1" />
              <span className="font-semibold text-sm">RSVP Window Closed</span>
              <p className="text-charcoal-600">The deadline for this event was {formattedDeadline}. New responses are no longer accepted.</p>
              {rsvpStatus && (
                <p className="font-semibold pt-1 text-brand-700">
                  Your recorded response: {rsvpStatus === 'IN' ? `Attending (${currentAttendees} guest${currentAttendees > 1 ? 's' : ''})` : 'Not Attending'}
                </p>
              )}
            </div>
          ) : submitted ? (
            <div className="text-center p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-display font-bold text-lg text-charcoal-900">
                Response Recorded: {rsvpStatus === 'IN' ? `Attending (${currentAttendees} ${currentAttendees === 1 ? 'guest' : 'guests'})` : 'Not Attending (OUT)'}
              </h3>
              <p className="text-xs text-charcoal-600 leading-relaxed">
                {rsvpFeedback ||
                  (rsvpStatus === 'IN'
                    ? `Thank you, ${invitation.guestName}! Your attendance for ${currentAttendees} guest(s) has been confirmed.`
                    : `Thank you, ${invitation.guestName}. We have recorded that you cannot make it.`)}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={onChangeResponse}
                className="mt-2 text-xs"
              >
                Change My Response (Available until {formattedDeadline})
              </Button>
            </div>
          ) : (
            <div className="space-y-4 text-center">
              <div>
                <h3 className="font-display font-bold text-lg text-charcoal-900">
                  Will you be joining us?
                </h3>
                <p className="text-xs text-charcoal-500 mt-0.5">
                  Select your response below to notify the host privately
                </p>
              </div>

              <div className="space-y-4 max-w-sm mx-auto">
                <div className="text-left bg-surface-warm p-3 rounded-xl border border-surface-border">
                  <label htmlFor="default-attendee-select" className="text-xs font-semibold text-charcoal-800 block mb-1">
                    How many people will attend (including yourself)?
                  </label>
                  <select
                    id="default-attendee-select"
                    value={currentAttendees}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value));
                      if (setAttendeeCount) setAttendeeCount(val);
                      setCompanionCount(val - 1);
                    }}
                    className="w-full bg-white border border-surface-border rounded-lg px-2.5 py-1.5 text-xs text-charcoal-900 focus:outline-hidden focus:ring-2 focus:ring-brand-500"
                  >
                    <option value={1}>1 Person (Just {invitation.guestName})</option>
                    <option value={2}>2 People ({invitation.guestName} + 1)</option>
                    <option value={3}>3 People ({invitation.guestName} + 2)</option>
                    <option value={4}>4 People ({invitation.guestName} + 3)</option>
                    <option value={5}>5 People ({invitation.guestName} + 4)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => onRsvp('IN', currentAttendees)}
                    isLoading={submittingRsvp && rsvpStatus === 'IN'}
                    disabled={submittingRsvp}
                    className="bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20 py-3.5 font-semibold text-white"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    <span>Accept (IN)</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => onRsvp('OUT', 0)}
                    isLoading={submittingRsvp && rsvpStatus === 'OUT'}
                    disabled={submittingRsvp}
                    className="py-3.5 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 font-semibold"
                  >
                    <XCircle className="w-4 h-4 mr-1.5" />
                    <span>Decline (OUT)</span>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Privacy Guarantee Note */}
          <div className="pt-4 border-t border-surface-border text-center text-xs text-charcoal-400 space-y-1">
            <p className="flex items-center justify-center font-medium text-charcoal-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600 mr-1.5" />
              Private RSVP Guarantee
            </p>
            <p>
              Your RSVP details (response status, guest count, and optional notes) are collected solely on behalf of the event host to coordinate attendance and are never displayed to other guests or used for promotional marketing.{' '}
              <a href="/privacy" className="underline text-brand-700 hover:text-brand-800">
                Privacy Policy
              </a>
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}