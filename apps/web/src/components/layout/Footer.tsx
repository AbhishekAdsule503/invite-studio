'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';

export function Footer() {
  const pathname = usePathname();

  const isDashboardRoute =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/guests') ||
    pathname.startsWith('/events') ||
    pathname.startsWith('/invitations') ||
    pathname.startsWith('/subscription') ||
    pathname.startsWith('/invite') ||
    pathname.startsWith('/admin');

  if (isDashboardRoute) {
    return null;
  }

  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#20070E] text-[#E5DCD3] border-t border-[#380C19] py-8 sm:py-10 text-xs">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="flex flex-col md:flex-row items-center md:items-start justify-between gap-6 md:gap-8 pb-6 border-b border-[#380C19]/80 text-center md:text-left">
          {/* Brand Identity & Short Mission */}
          <div className="space-y-2 max-w-sm flex flex-col items-center md:items-start">
            <Link href="/" className="inline-flex items-center space-x-2.5 group">
              <div className="w-8 h-8 rounded-xl bg-[#380C19] border border-[#D8B66E]/40 flex items-center justify-center p-1 shadow-sm shrink-0">
                <Image
                  src="/brand/logo.png"
                  alt="A Social Toolkit Logo"
                  width={28}
                  height={19}
                  className="object-contain"
                />
              </div>
              <span className="font-serif font-bold text-lg text-white tracking-tight">
                A Social Toolkit
              </span>
            </Link>
            <p className="text-[#B9AAA5] text-[11px] sm:text-xs leading-relaxed">
              All-in-one social management platform for digital invitations, relationship organization, and private RSVP tracking.
            </p>
          </div>

          {/* Essential Navigation & Legal Links */}
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-5 sm:gap-x-6 gap-y-2 text-xs text-[#B9AAA5]">
            <Link href="/#hero" className="hover:text-[#D8B66E] transition-colors">
              Home
            </Link>
            <Link href="/#how-it-works" className="hover:text-[#D8B66E] transition-colors">
              How It Works
            </Link>
            <Link href="/#guest-management" className="hover:text-[#D8B66E] transition-colors">
              Guest Management
            </Link>
            <Link href="/#pricing" className="hover:text-[#D8B66E] transition-colors">
              Pricing
            </Link>
            <Link href="/#about" className="hover:text-[#D8B66E] transition-colors">
              About Us
            </Link>
            <span className="text-[#380C19] hidden sm:inline">&bull;</span>
            <Link href="/privacy" className="hover:text-[#D8B66E] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#D8B66E] transition-colors">
              Terms
            </Link>
            <Link href="/refund" className="hover:text-[#D8B66E] transition-colors">
              Refunds
            </Link>
            <Link href="mailto:support@asocialtoolkit.com" className="hover:text-[#D8B66E] transition-colors">
              Contact
            </Link>
          </div>
        </div>

        {/* Minimal Bottom Bar */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[#887A78] text-[11px] text-center sm:text-left">
          <p>&copy; {currentYear} A Social Toolkit. All rights reserved.</p>
          <p className="text-[#887A78]/70">Strict RSVP Privacy &bull; Zero Cross-Guest Tracking</p>
        </div>
      </div>
    </footer>
  );
}
