import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function PrivacyPolicyPage() {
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
              Data Protection &amp; Consent Governance
            </span>
            <span className="text-[10px] font-mono text-[#5C2032] bg-white border border-[#E9DED1] px-2.5 py-1 rounded-full">
              Version: 2026-12-v1
            </span>
          </div>
          <h1 className="font-serif font-bold text-3xl sm:text-4xl text-[#34232B] mt-2">
            Privacy Policy
          </h1>
          <p className="text-xs text-[#887A78] mt-1">
            Last updated: December 2026 &bull; A Social Toolkit
          </p>
        </div>

        <div className="p-6 sm:p-8 rounded-3xl bg-white border border-[#E9DED1] shadow-xs space-y-6 text-sm text-[#57464E] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">1. Operator Details &amp; Scope</h2>
            <p>
              This Privacy Policy describes how <strong>A Social Toolkit</strong> (operated by{' '}
              <span className="font-mono text-xs bg-[#FAF5EE] px-1.5 py-0.5 rounded border border-[#E9DED1]">
                [Registered Entity Name / Legal Operator Placeholder]
              </span>
              ,{' '}
              <span className="font-mono text-xs bg-[#FAF5EE] px-1.5 py-0.5 rounded border border-[#E9DED1]">
                [Registered Business Address Placeholder]
              </span>
              ) collects, uses, stores, and protects personal data across our digital invitation and guest management platform.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">2. Information We Collect</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                <strong>Host Account Information:</strong> Full name, email address, optional linked mobile number, and one-time email verification records.
              </li>
              <li>
                <strong>User-Provided Guest Contact Information:</strong> Names, WhatsApp phone numbers, and optional email addresses, mailing addresses, relationships, birthdays, or anniversary dates that an authenticated host explicitly chooses to add manually, import from an Excel/CSV spreadsheet, or select using a browser device Contact Picker.
              </li>
              <li>
                <strong>Event &amp; Invitation Data:</strong> Event titles, occasion types, dates, times, venues, RSVP deadlines, and custom invitation text uploaded by the host.
              </li>
              <li>
                <strong>Guest RSVP Submissions:</strong> Attendance choice (Attending / Not Attending), guest headcount, and optional notes submitted by an invitee via a unique invitation link.
              </li>
              <li>
                <strong>Payment &amp; Billing Records:</strong> Subscription plan selections, transaction identifiers, order references, and payment verification metadata processed via Razorpay. We never store raw credit/debit card numbers, CVV codes, or net-banking passwords.
              </li>
              <li>
                <strong>Consent &amp; Security Audit Metadata:</strong> Server-side acceptance/withdrawal timestamps, policy versions, request source, IP address, and browser user-agent strings recorded to prove explicit consent decisions.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">3. Explicit Consent &amp; Strict Purpose Limitation for Contact Data</h2>
            <p>
              A Social Toolkit enforces strict separation between general account registration and permission to process contact data. Accepting our Privacy Policy or Terms &amp; Conditions does <strong>not</strong> grant permission to read, import, upload, store, or process any contact information.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>Contact access, Excel/CSV imports, device Contact Picker usage, event guest assignment, and birthday/anniversary contact queries remain blocked unless you have active, explicitly granted <strong>Contact Data Processing</strong> consent.</li>
              <li>We only process contacts that you actively provide or select. We never harvest your full device address book silently in the background.</li>
              <li>Contact details are used solely to help you organize your event guest lists, prepare personalized invitation links, dispatch invitations you initiate, and track RSVPs.</li>
              <li>We never sell contact lists, rent guest phone numbers, allow advertising trackers inside invitations, or send unsolicited promotional messages to your guests.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">4. Guest RSVP Confidentiality</h2>
            <p>
              Guest RSVP details (attendance status, attendee count, and optional message) are collected solely on behalf of the event host to help coordinate attendance for that event. Individual responses are never displayed publicly or to other guests, and guest details collected via RSVP are never used for promotional marketing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">5. Service Providers &amp; Data Transfers</h2>
            <p>We rely only on essential infrastructure and communication providers required to operate the platform:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li><strong>Managed PostgreSQL Hosting:</strong> Stores tenant-isolated account, event, guest, subscription, and consent audit records.</li>
              <li><strong>Brevo SMTP Email Relay:</strong> Delivers transactional 5-digit authentication OTP codes and essential service notices.</li>
              <li><strong>Razorpay:</strong> Processes paid subscription orders, payment signatures, and webhook verification events.</li>
              <li><strong>WhatsApp Click-to-Chat (User-Initiated):</strong> Generates deep links enabling hosts to open WhatsApp directly with pre-filled invitation text without bulk automated third-party contact scraping.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">6. Data Retention, Consent Withdrawal &amp; Deletion Rights</h2>
            <p>
              You remain in control of your data and consent choices at all times via{' '}
              <Link href="/settings" className="text-[#5C2032] font-semibold underline hover:text-[#401526]">
                Privacy &amp; Consent Preferences
              </Link>
              :
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                <strong>Withdraw Promotional Consent:</strong> You may opt out of optional promotional announcements at any time without affecting access to platform features.
              </li>
              <li>
                <strong>Withdraw Contact Data Processing Consent:</strong> You may withdraw contact permission at any time. Contact reading, imports, exports, and reminder queries stop immediately across both frontend and backend while existing data remains preserved unless you request deletion.
              </li>
              <li>
                <strong>Data &amp; Account Deletion Requests:</strong> You may submit a deletion request for imported guest contacts or your entire account directly from Settings or by emailing{' '}
                <span className="font-mono text-[#401526]">support@asocialtoolkit.com</span>. Transaction invoices and statutory payment logs may be retained solely as required for tax and accounting compliance.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">7. Security &amp; Tenant Isolation</h2>
            <p>
              Host workspaces are logically segregated by tenant identifier at the API and database query layer. Authentication uses short-lived JWT access tokens and hashed one-time verification codes, and public invitation links use high-entropy random tokens.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif font-bold text-xl text-[#34232B]">8. Privacy Contact</h2>
            <p>
              Questions about this Privacy Policy, consent audit records, or data deletion may be sent to{' '}
              <span className="font-mono text-[#401526]">support@asocialtoolkit.com</span>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
