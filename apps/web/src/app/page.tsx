'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Check,
  FileSpreadsheet,
  Lock,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Users
} from 'lucide-react';
import { subscriptionService, SubscriptionPlan } from '@/services/subscription.service';

type BillingInterval = 'MONTHLY' | 'YEARLY';

const FALLBACK_PLANS: SubscriptionPlan[] = [
  {
    id: 'personal-plan',
    name: 'Personal',
    code: 'PERSONAL',
    description: 'For individuals hosting personal celebrations and managing a private guest list.',
    priceMonthly: 9900,
    priceYearly: 99900,
    currency: 'INR',
    hasMonthlyBilling: true,
    hasYearlyBilling: true,
    maxEvents: 2,
    maxGuestsPerEvent: 500,
    maxPermanentGuests: 200,
    maxContacts: 200,
    maxContactsYearly: 750,
    maxCampaignsPerMonth: 2,
    maxCampaignsPerMonthYearly: 4,
    maxAutomatedWhatsApp: 0,
    maxWorkspaceMembers: 1,
    canExportContacts: true,
    canImportContacts: false,
    hasReminders: false,
    reminderTypes: [],
    canCustomBranding: false,
    hasPrioritySupport: false,
    hasFamilyCategorisation: false,
    hasAdvancedSearch: false,
    canUploadCustomTemplates: true,
    canCustomInviteUpload: true,
    tier: 1,
    displayOrder: 1,
    isPopular: true,
    isActive: true,
    isLegacy: false,
    features: [
      '10 premium invitation templates',
      'Personalized invitation creation',
      'Contact groups & relationship labels',
      'Manual WhatsApp invitation sharing',
      'Contact export'
    ]
  },
  {
    id: 'family-plan',
    name: 'Family',
    code: 'FAMILY',
    description: 'Built for households organizing weddings, anniversaries, and recurring family occasions.',
    priceMonthly: 19900,
    priceYearly: 199900,
    currency: 'INR',
    hasMonthlyBilling: true,
    hasYearlyBilling: true,
    maxEvents: 5,
    maxGuestsPerEvent: 500,
    maxPermanentGuests: 500,
    maxContacts: 500,
    maxContactsYearly: 1500,
    maxCampaignsPerMonth: 5,
    maxCampaignsPerMonthYearly: 10,
    maxAutomatedWhatsApp: 0,
    maxWorkspaceMembers: 1,
    canExportContacts: true,
    canImportContacts: true,
    hasReminders: true,
    reminderTypes: ['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL'],
    canCustomBranding: false,
    hasPrioritySupport: false,
    hasFamilyCategorisation: true,
    hasAdvancedSearch: true,
    canUploadCustomTemplates: true,
    canCustomInviteUpload: true,
    tier: 2,
    displayOrder: 2,
    isPopular: false,
    isActive: true,
    isLegacy: false,
    features: [
      'All Personal & included premium templates',
      'Family-wise contact categorisation',
      'Birthday, anniversary & festival reminders',
      'Advanced contact search & filtering',
      'Contact import & export',
      'Manual WhatsApp invitation sharing'
    ]
  },
  {
    id: 'family-plus-plan',
    name: 'Family Plus',
    code: 'FAMILY_PLUS',
    description: 'Expanded capacity, shared access, custom branding, and priority support for large gatherings.',
    priceMonthly: 39900,
    priceYearly: 399900,
    currency: 'INR',
    hasMonthlyBilling: true,
    hasYearlyBilling: true,
    maxEvents: 8,
    maxGuestsPerEvent: 500,
    maxPermanentGuests: 1000,
    maxContacts: 1000,
    maxContactsYearly: 3000,
    maxCampaignsPerMonth: 8,
    maxCampaignsPerMonthYearly: 16,
    maxAutomatedWhatsApp: 500,
    maxWorkspaceMembers: 2,
    canExportContacts: true,
    canImportContacts: true,
    hasReminders: true,
    reminderTypes: ['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'CUSTOM'],
    canCustomBranding: true,
    hasPrioritySupport: true,
    hasFamilyCategorisation: true,
    hasAdvancedSearch: true,
    canUploadCustomTemplates: true,
    canCustomInviteUpload: true,
    tier: 3,
    displayOrder: 3,
    isPopular: false,
    isActive: true,
    isLegacy: false,
    features: [
      'All templates & exclusive designs',
      'Advanced contact segmentation',
      'Shared family access (max 2 members including owner)',
      'Advanced event management',
      'Custom invitation branding',
      '500 automated WhatsApp messages / month',
      'Advanced reminders & search',
      'Priority support'
    ]
  }
];

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Organize Your Contacts',
    description:
      'Import your contacts or add them manually. Organize people using relationship labels and contact groups.',
    icon: Users
  },
  {
    number: '02',
    title: 'Create Your Event',
    description:
      'Create an event, manage your guest list and prepare a personalized invitation.',
    icon: Calendar
  },
  {
    number: '03',
    title: 'Share & Track Responses',
    description:
      'Share invitations with guests and track RSVP responses from one convenient dashboard.',
    icon: Check
  }
];

const GUEST_MANAGEMENT_FEATURES = [
  {
    title: 'Contact Management',
    description: 'Store and organize personal contacts in one reusable address book for upcoming celebrations.',
    icon: Users
  },
  {
    title: 'Excel Import & Export',
    description: 'Import and validate contact lists from spreadsheet files and export guest records when needed.',
    icon: FileSpreadsheet
  },
  {
    title: 'Relationship Categorization',
    description: 'Organize contacts into family, relatives, friends, colleagues, and custom relationship groups.',
    icon: UserCheck
  },
  {
    title: 'Event Management',
    description: 'Create and manage multiple events with separate guest selections, schedules, and RSVP deadlines.',
    icon: Calendar
  },
  {
    title: 'Invitation Sharing',
    description: 'Generate unique guest invitation links and share them directly through WhatsApp click-to-chat.',
    icon: MessageSquare
  },
  {
    title: 'RSVP Tracking',
    description: 'Track confirmed, declined, and pending attendance headcounts cleanly from your dashboard.',
    icon: Check
  },
  {
    title: 'Privacy',
    description: 'Keep contact lists, consent preferences, and individual RSVP responses protected under strict privacy rules.',
    icon: Lock
  }
];

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}

function filterPlanBullets(features: string[]): string[] {
  return features.filter(
    (feat) =>
      !/^up to [\d,]+\s+(contacts|guests per event)/i.test(feat.trim()) &&
      !/^\d+\s+campaigns\/month/i.test(feat.trim())
  );
}

export default function LandingPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>(FALLBACK_PLANS);
  const [billingCycle, setBillingCycle] = useState<BillingInterval>('MONTHLY');

  useEffect(() => {
    let mounted = true;
    subscriptionService
      .getPlans()
      .then((res) => {
        if (!mounted || !Array.isArray(res?.plans)) return;
        const activePaid = res.plans.filter(
          (p) => !p.isLegacy && p.isActive !== false && ['PERSONAL', 'FAMILY', 'FAMILY_PLUS'].includes(p.code)
        );
        if (activePaid.length > 0) {
          setPlans(activePaid);
        }
      })
      .catch(() => {
        // Retain exact fallback matching production SubscriptionPlan records
      });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="flex-1 flex flex-col bg-[#F8F3EB] text-[#34232B] overflow-x-hidden selection:bg-[#D8B66E]/30 selection:text-[#401526]">
      {/* =====================================================================
          1. HOME / HERO SECTION
          ===================================================================== */}
      <section
        id="hero"
        className="scroll-mt-20 sm:scroll-mt-24 bg-[#2E0B17] text-white border-b border-[#3E1322]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.22em] text-[#D8B66E]">
                A Social Toolkit
              </p>

              <h1 className="font-serif font-bold text-4xl sm:text-5xl lg:text-[54px] tracking-tight text-white leading-[1.1]">
                Make Every Gathering{' '}
                <span className="italic font-normal text-[#D8B66E]">More Connected.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#E5DCD3] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                One simple platform to organize your contacts, manage guests, create invitations and bring your social events together.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
                <Link href="/login?tab=register" className="w-full sm:w-auto">
                  <button
                    type="button"
                    className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 bg-[#D8B66E] hover:bg-[#E4C582] text-[#2E0B17] font-semibold text-sm px-7 py-3.5 rounded-full transition-colors"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="w-4 h-4 text-[#2E0B17]" />
                  </button>
                </Link>

                <a href="#how-it-works" className="w-full sm:w-auto">
                  <button
                    type="button"
                    className="w-full sm:w-auto inline-flex items-center justify-center bg-transparent hover:bg-[#3B1020] text-[#F8F3EB] border border-[#D8B66E]/35 font-medium text-sm px-7 py-3.5 rounded-full transition-colors"
                  >
                    <span>Explore How It Works</span>
                  </button>
                </a>
              </div>
            </div>

            {/* Subtle Workspace Preview */}
            <div className="lg:col-span-6">
              <div className="max-w-lg mx-auto rounded-3xl bg-[#FFFDFC] text-[#34232B] border border-[#E9DED1] p-5 sm:p-7 shadow-xl">
                <div className="flex items-center justify-between pb-4 border-b border-[#E9DED1]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#887A78]">
                      Host Workspace
                    </p>
                    <h2 className="font-serif font-bold text-xl text-[#34232B] mt-0.5">
                      Mehta Family Reception
                    </h2>
                  </div>
                  <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-[#F8F3EB] text-[#401526] border border-[#E9DED1]">
                    RSVP Active
                  </span>
                </div>

                {/* Relationship Tags */}
                <div className="py-4 flex flex-wrap gap-2 text-[11px] font-medium">
                  <span className="px-3 py-1 rounded-full bg-[#401526] text-white">All Guests</span>
                  <span className="px-3 py-1 rounded-full bg-[#F8F3EB] text-[#57464E] border border-[#E9DED1]">Family</span>
                  <span className="px-3 py-1 rounded-full bg-[#F8F3EB] text-[#57464E] border border-[#E9DED1]">Relatives</span>
                  <span className="px-3 py-1 rounded-full bg-[#F8F3EB] text-[#57464E] border border-[#E9DED1]">Friends</span>
                </div>

                {/* Sample Guest Rows */}
                <div className="divide-y divide-[#E9DED1] border-y border-[#E9DED1] text-xs">
                  <div className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#34232B]">Rajesh &amp; Sunita Verma</p>
                      <p className="text-[11px] text-[#887A78]">Family &bull; Personal Link Ready</p>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                      Confirmed (2)
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#34232B]">Vikramaditya Rathore</p>
                      <p className="text-[11px] text-[#887A78]">Friends &bull; WhatsApp Shared</p>
                    </div>
                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                      Confirmed (1)
                    </span>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#34232B]">Priya &amp; Rohan Kulkarni</p>
                      <p className="text-[11px] text-[#887A78]">Relatives &bull; Invitation Sent</p>
                    </div>
                    <span className="text-[11px] font-medium text-[#887A78] bg-[#F8F3EB] px-2.5 py-0.5 rounded-full">
                      Awaiting RSVP
                    </span>
                  </div>
                </div>

                {/* Aggregate RSVP Strip */}
                <div className="pt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="p-2.5 rounded-xl bg-[#F8F3EB]">
                    <span className="text-[10px] uppercase tracking-wider text-[#887A78] block">Attending</span>
                    <span className="font-serif font-bold text-lg text-[#401526]">142</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8F3EB]">
                    <span className="text-[10px] uppercase tracking-wider text-[#887A78] block">Awaiting</span>
                    <span className="font-serif font-bold text-lg text-[#401526]">28</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8F3EB]">
                    <span className="text-[10px] uppercase tracking-wider text-[#887A78] block">Limit / Event</span>
                    <span className="font-serif font-bold text-lg text-[#401526]">500</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. HOW IT WORKS SECTION (3 Simple Steps)
          ===================================================================== */}
      <section
        id="how-it-works"
        className="scroll-mt-20 sm:scroll-mt-24 py-20 sm:py-28 bg-[#FFFDFC] border-b border-[#E9DED1]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#5C2032]">
              How It Works
            </p>
            <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#34232B] tracking-tight">
              Three Simple Steps to Host With Clarity
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.number}
                  className="pt-6 border-t border-[#E9DED1] space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif font-semibold text-2xl text-[#D8B66E]">
                      {item.number}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#F8F3EB] text-[#401526] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="font-serif font-bold text-xl text-[#34232B]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#6E5E65] leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. GUEST MANAGEMENT SECTION (7 Core Implemented Features)
          ===================================================================== */}
      <section
        id="guest-management"
        className="scroll-mt-20 sm:scroll-mt-24 py-20 sm:py-28 bg-[#F8F3EB] border-b border-[#E9DED1]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="max-w-2xl space-y-3">
            <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#5C2032]">
              Guest Management
            </p>
            <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#34232B] tracking-tight">
              Built Around Contacts, Invitations &amp; Privacy
            </h2>
            <p className="text-sm sm:text-base text-[#6E5E65] leading-relaxed">
              Every tool inside A Social Toolkit works together so you can maintain your guest directory cleanly and coordinate events without spreadsheet clutter.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
            {GUEST_MANAGEMENT_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex items-start space-x-4">
                  <div className="w-10 h-10 rounded-xl bg-[#FFFDFC] border border-[#E9DED1] text-[#401526] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-serif font-bold text-lg text-[#34232B]">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-[#6E5E65] leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. PRICING SECTION (Live DB Source of Truth + Monthly/Annual Toggle)
          ===================================================================== */}
      <section
        id="pricing"
        className="scroll-mt-20 sm:scroll-mt-24 py-20 sm:py-28 bg-[#FFFDFC] border-b border-[#E9DED1]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#5C2032]">
                Pricing
              </p>
              <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#34232B] tracking-tight">
                Simple Plans for Every Hosting Need
              </h2>
              <p className="text-sm sm:text-base text-[#6E5E65]">
                Every paid plan supports up to <strong>500 guests per event</strong>, personalized invitation links, and manual WhatsApp sharing.
              </p>
            </div>

            {/* Monthly / Annual Billing Toggle */}
            <div
              role="group"
              aria-label="Billing interval"
              className="inline-flex items-center p-1 rounded-full bg-[#F8F3EB] border border-[#E9DED1] self-start md:self-auto"
            >
              <button
                type="button"
                onClick={() => setBillingCycle('MONTHLY')}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                  billingCycle === 'MONTHLY'
                    ? 'bg-[#401526] text-white'
                    : 'text-[#57464E] hover:text-[#34232B]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('YEARLY')}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors inline-flex items-center space-x-1.5 ${
                  billingCycle === 'YEARLY'
                    ? 'bg-[#401526] text-white'
                    : 'text-[#57464E] hover:text-[#34232B]'
                }`}
              >
                <span>Annual</span>
                <span
                  className={`text-[10px] font-bold ${
                    billingCycle === 'YEARLY' ? 'text-[#D8B66E]' : 'text-emerald-700'
                  }`}
                >
                  Save ~16%
                </span>
              </button>
            </div>
          </div>

          {/* 3-Column Pricing Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-stretch">
            {plans.map((plan) => {
              const isMonthly = billingCycle === 'MONTHLY';
              const pricePaise = isMonthly ? plan.priceMonthly || 0 : plan.priceYearly;
              const contactsLimit = isMonthly
                ? plan.maxContacts ?? plan.maxPermanentGuests
                : plan.maxContactsYearly ?? plan.maxContacts ?? plan.maxPermanentGuests;
              const campaignsLimit = isMonthly
                ? plan.maxCampaignsPerMonth ?? plan.maxEvents
                : plan.maxCampaignsPerMonthYearly ?? plan.maxCampaignsPerMonth ?? plan.maxEvents;
              const guestsPerEvent = plan.maxGuestsPerEvent || 500;
              const featureList = filterPlanBullets(plan.features || []);

              return (
                <div
                  key={plan.id}
                  className={`rounded-3xl p-7 sm:p-8 flex flex-col justify-between transition-colors ${
                    plan.isPopular
                      ? 'bg-[#FFFDFC] border-2 border-[#401526]'
                      : 'bg-[#F8F3EB]/60 border border-[#E9DED1]'
                  }`}
                >
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 min-h-[24px]">
                        <h3 className="font-serif font-bold text-2xl text-[#34232B]">
                          {plan.name}
                        </h3>
                        {plan.isPopular && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#401526] text-[#D8B66E]">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6E5E65] leading-relaxed min-h-[36px]">
                        {plan.description}
                      </p>
                    </div>

                    {/* Price */}
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-serif font-bold text-4xl text-[#34232B]">
                          {formatInr(pricePaise)}
                        </span>
                        <span className="text-xs text-[#887A78] font-medium">
                          {isMonthly ? '/ month' : '/ year'}
                        </span>
                      </div>
                      {!isMonthly && (
                        <p className="text-[11px] text-emerald-700 font-medium mt-1">
                          Higher monthly contact &amp; campaign capacity included
                        </p>
                      )}
                    </div>

                    {/* Core Quotas matching Authenticated Dashboard */}
                    <div className="rounded-2xl bg-[#FFFDFC] border border-[#E9DED1] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E5E65]">Saved contacts</span>
                        <strong className="text-[#34232B]">
                          {contactsLimit.toLocaleString('en-IN')}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E5E65]">Invitation campaigns</span>
                        <strong className="text-[#34232B]">{campaignsLimit} / month</strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E5E65]">Guests per event</span>
                        <strong className="text-[#34232B]">Up to {guestsPerEvent}</strong>
                      </div>
                    </div>

                    {/* Enabled Plan Features */}
                    <ul className="space-y-2.5 text-xs text-[#57464E]">
                      {featureList.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <Check className="w-3.5 h-3.5 text-[#401526] shrink-0 mt-0.5" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-8">
                    <Link href="/login?tab=register" className="block">
                      <button
                        type="button"
                        className={`w-full py-3 rounded-full text-xs font-semibold transition-colors ${
                          plan.isPopular
                            ? 'bg-[#401526] hover:bg-[#2D0A17] text-white'
                            : 'bg-[#FFFDFC] hover:bg-[#401526] text-[#34232B] hover:text-white border border-[#E9DED1] hover:border-[#401526]'
                        }`}
                      >
                        Choose {plan.name}
                      </button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. ABOUT US SECTION
          ===================================================================== */}
      <section
        id="about"
        className="scroll-mt-20 sm:scroll-mt-24 py-20 sm:py-28 bg-[#F8F3EB] border-b border-[#E9DED1]"
      >
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <p className="text-[11px] font-sans font-semibold uppercase tracking-[0.2em] text-[#5C2032]">
            About Us
          </p>
          <h2 className="font-serif font-bold text-3xl sm:text-4xl text-[#34232B] tracking-tight">
            Bringing Your Social World Together.
          </h2>
          <p className="text-sm sm:text-base text-[#6E5E65] leading-relaxed">
            A Social Toolkit is designed to simplify the way people organize their contacts, manage gatherings and coordinate invitations. Our goal is to make everyday social management easier through one simple, accessible platform.
          </p>
          <div className="pt-2 inline-flex items-center space-x-2 text-xs text-[#57464E]">
            <ShieldCheck className="w-4 h-4 text-[#401526]" />
            <span>Built with consent-first contact handling and aggregate RSVP privacy.</span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. FINAL CTA SECTION
          ===================================================================== */}
      <section className="py-20 sm:py-24 bg-[#2E0B17] text-white text-center">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <h2 className="font-serif font-bold text-3xl sm:text-4xl text-white tracking-tight">
            Ready to Organize Your Social World?
          </h2>
          <p className="text-sm sm:text-base text-[#E5DCD3] max-w-xl mx-auto leading-relaxed">
            Bring your contacts, events and invitations together in one place.
          </p>
          <div className="pt-3">
            <Link href="/login?tab=register" className="inline-block">
              <button
                type="button"
                className="inline-flex items-center justify-center space-x-2 bg-[#D8B66E] hover:bg-[#E4C582] text-[#2E0B17] font-semibold text-sm px-8 py-3.5 rounded-full transition-colors"
              >
                <span>Create Your Account</span>
                <ArrowRight className="w-4 h-4 text-[#2E0B17]" />
              </button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
