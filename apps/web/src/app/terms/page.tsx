import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function TermsConditionsPage() {
  return (
    <div className="bg-[#F8F3EB] min-h-screen py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <Link
            href="/"
            className="inline-flex items-center text-xs font-semibold text-[#5C2032] hover:text-[#401526] mb-4 space-x-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#D8B66E] bg-[#401526] px-2.5 py-1 rounded-full">
              Platform Terms of Service
            </span>
            <span className="text-[10px] font-mono text-[#5C2032] bg-white border border-[#E9DED1] px-2.5 py-1 rounded-full">
              Version: 2026-12-v1
            </span>
          </div>
          <h1 className="font-serif font-bold text-3xl sm:text-4xl text-[#34232B] mt-2">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-[#887A78] mt-1">
            Last updated: December 2026 &bull; A Social Toolkit
          </p>
        </div>

        <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E9DED1] shadow-xs space-y-6 text-sm text-[#57464E] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">1. Acceptance of Terms</h2>
            <p>
              By creating an account or using <strong>A Social Toolkit</strong> (operated by{' '}
              <span className="font-mono text-xs bg-[#FAF5EE] px-1.5 py-0.5 rounded border border-[#E9DED1]">
                [Registered Entity Name / Legal Operator Placeholder]
              </span>
              ,{' '}
              <span className="font-mono text-xs bg-[#FAF5EE] px-1.5 py-0.5 rounded border border-[#E9DED1]">
                [Registered Business Address Placeholder]
              </span>
              ), you agree to be bound by these Terms &amp; Conditions and our{' '}
              <Link href="/privacy" className="text-[#5C2032] font-semibold underline hover:text-[#401526]">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">2. Account Registration &amp; Security</h2>
            <p>
              You agree to register using accurate personal details and maintain control of your verified email inbox and session credentials. You are responsible for all activities conducted under your host workspace.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">3. Contact Data Permission, Host Authority &amp; Anti-Spam Rules</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                Uploading, importing, or processing guest contacts requires separate, active explicit consent from you inside the platform, which you may withdraw at any time in{' '}
                <Link href="/settings" className="text-[#5C2032] font-semibold underline hover:text-[#401526]">
                  Privacy &amp; Consent Preferences
                </Link>
                .
              </li>
              <li>
                When importing or submitting guest contact details, you represent that you have an appropriate personal relationship with those individuals or authorization to invite them to your private celebration. Your host declaration is recorded separately and does not substitute for individual guest consent outside your personal event context.
              </li>
              <li>
                You must not use A Social Toolkit for unsolicited commercial bulk messaging, scraped contact lists, third-party lead lists, phishing, or unlawful harassment.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">4. Host-Only Invitation Sharing</h2>
            <p>
              Only authenticated event hosts and authorized workspace members may generate or distribute invitation links. Public invitation pages are intended exclusively for the named guest&apos;s personal RSVP response.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">5. Paid Subscription Plans &amp; Quotas</h2>
            <p>
              Access to active invitation features requires an active Personal, Family, or Family Plus subscription verified server-side via Razorpay payment and webhook checks. Event quotas, guest limits, workspace member limits, and reminder features are enforced strictly by your active plan tier.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">6. Intellectual Property &amp; Host Content</h2>
            <p>
              The A Social Toolkit brand, typography pairings, software code, and platform design system belong to A Social Toolkit. Event descriptions, guest lists, and custom artwork provided by hosts remain owned by their respective hosts.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">7. Contact &amp; Support</h2>
            <p>
              For billing, legal, or privacy inquiries, please contact{' '}
              <span className="font-mono text-[#401526]">support@asocialtoolkit.com</span>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
