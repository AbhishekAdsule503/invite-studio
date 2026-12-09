'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X, ArrowLeft } from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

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

  const isAuthRoute = pathname.startsWith('/login') || pathname.startsWith('/verify-otp') || pathname.startsWith('/complete-profile');

  const navLinks = [
    { href: '/#hero', label: 'Home' },
    { href: '/#how-it-works', label: 'How It Works' },
    { href: '/#guest-management', label: 'Guest Management' },
    { href: '/#pricing', label: 'Pricing' },
    { href: '/#about', label: 'About Us' }
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#FFFDFC]/95 backdrop-blur-md border-b border-[#E9DED1] transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
        {/* Brand Logo & Brand Name */}
        <Link href="/#hero" className="flex items-center space-x-2 sm:space-x-3 group shrink-0 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#380C19] border border-[#D8B66E]/40 flex items-center justify-center p-1 sm:p-1.5 shadow-sm shadow-[#380C19]/20 group-hover:scale-105 transition-transform duration-200 shrink-0">
            <Image
              src="/brand/logo.png"
              alt="A Social Toolkit Logo"
              width={40}
              height={28}
              className="object-contain w-full h-full"
              priority
            />
          </div>
          <div className="flex flex-col justify-center min-w-0">
            <span className="font-serif font-bold text-base sm:text-xl tracking-tight text-[#380C19] leading-tight group-hover:text-[#5C2032] transition-colors whitespace-nowrap">
              A Social Toolkit
            </span>
            <span className="hidden md:block text-[9px] font-sans font-semibold tracking-[0.16em] text-[#887A78] uppercase mt-0.5 whitespace-nowrap">
              Social Management Platform
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        {!isAuthRoute && (
          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center space-x-0.5 xl:space-x-2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-2.5 xl:px-3 py-2 rounded-xl text-xs xl:text-sm font-medium text-[#4D3A44] hover:text-[#380C19] hover:bg-[#F8F3EB] transition-colors whitespace-nowrap"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
          {isAuthRoute ? (
            <Link href="/" className="inline-flex items-center text-xs sm:text-sm font-semibold text-[#4D3A44] hover:text-[#380C19] transition-colors px-2 py-1.5">
              <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
              <span>Home</span>
            </Link>
          ) : (
            <>
              <Link
                href="/login?tab=login"
                className="hidden sm:inline-block text-xs xl:text-sm font-semibold text-[#4D3A44] hover:text-[#380C19] transition-colors px-2.5 xl:px-3 py-2 rounded-xl hover:bg-[#F8F3EB] whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link href="/login?tab=register" className="shrink-0">
                <button
                  type="button"
                  className="inline-flex items-center space-x-1.5 bg-[#401526] hover:bg-[#2D0A17] text-white text-xs xl:text-sm font-semibold px-3 py-1.5 sm:px-5 sm:py-2.5 rounded-full shadow-sm shadow-[#401526]/15 hover:shadow-md transition-all active:scale-[0.98] whitespace-nowrap"
                >
                  <span>Create</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D8B66E] shrink-0" />
                </button>
              </Link>

              {/* Mobile Hamburger Toggle */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Toggle menu"
                aria-expanded={mobileMenuOpen}
                className="lg:hidden p-1.5 sm:p-2 rounded-xl text-[#380C19] hover:bg-[#F8F3EB] transition-colors shrink-0"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Menu Sliding Drawer */}
      {mobileMenuOpen && !isAuthRoute && (
        <div className="lg:hidden border-t border-[#E9DED1] bg-[#FFFDFC] px-4 pt-3 pb-5 space-y-3 shadow-lg">
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#44323A] hover:bg-[#F8F3EB] hover:text-[#380C19] transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="pt-3 border-t border-[#E9DED1] flex flex-col space-y-2">
            <Link
              href="/login?tab=login"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 text-sm font-semibold text-[#44323A] rounded-xl hover:bg-[#F8F3EB] border border-surface-border"
            >
              Sign In
            </Link>
            <Link
              href="/login?tab=register"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 bg-[#401526] text-white text-sm font-semibold rounded-full shadow-sm flex items-center justify-center space-x-2"
            >
              <span>Create Account</span>
              <ArrowRight className="w-4 h-4 text-[#D8B66E]" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
