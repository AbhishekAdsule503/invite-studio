'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Mail, ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import { authService } from '@/services/auth.service';

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

export default function LoginPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'register' | 'login'>('register');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'login' || tab === 'register') {
        setActiveTab(tab);
      }
    }
  }, []);

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  // Separate explicit consent checkboxes (all unchecked by default)
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [contactConsentGranted, setContactConsentGranted] = useState(false);
  const [promotionalConsentGranted, setPromotionalConsentGranted] = useState(false);

  // Field error states
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [privacyError, setPrivacyError] = useState('');
  const [termsError, setTermsError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [loading, setLoading] = useState(false);

  const resetErrors = () => {
    setNameError('');
    setEmailError('');
    setPrivacyError('');
    setTermsError('');
    setGeneralError('');
  };

  const handleTabSwitch = (tab: 'register' | 'login') => {
    setActiveTab(tab);
    resetErrors();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetErrors();

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    let hasError = false;

    if (activeTab === 'register') {
      if (!cleanName || cleanName.length < 2) {
        setNameError('Full name must be at least 2 characters');
        hasError = true;
      }
      if (!privacyPolicyAccepted) {
        setPrivacyError('You must accept the Privacy Policy to register.');
        hasError = true;
      }
      if (!termsAccepted) {
        setTermsError('You must accept the Terms & Conditions to register.');
        hasError = true;
      }
    }

    if (!cleanEmail) {
      setEmailError('Email address is required');
      hasError = true;
    } else if (!isValidEmail(cleanEmail)) {
      setEmailError('Please enter a valid email address');
      hasError = true;
    }

    if (hasError) return;

    const registrationConsents =
      activeTab === 'register'
        ? {
            privacyPolicyAccepted,
            termsAccepted,
            contactConsentGranted,
            promotionalConsentGranted
          }
        : undefined;

    setLoading(true);
    try {
      const response = await authService.sendEmailOtp(cleanEmail, {
        name: cleanName || undefined,
        isRegistration: activeTab === 'register',
        consents: registrationConsents
      });

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          'pending_registration',
          JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            isRegistration: activeTab === 'register',
            consents: registrationConsents,
            otpSentAt: Date.now(),
            cooldownSeconds: response.resendCooldownSeconds || 60
          })
        );
      }

      router.push(`/verify-otp?email=${encodeURIComponent(response.email || cleanEmail)}`);
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (err instanceof Error ? err.message : 'Failed to send verification code');
      setGeneralError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-3 sm:p-6 my-auto">
      <Card className="w-full max-w-md shadow-lg border-surface-border bg-surface-card">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#380C19] border border-[#D8B66E]/40 flex items-center justify-center p-1.5 mb-3 shadow-sm shadow-[#380C19]/25">
            <Image
              src="/brand/logo.png"
              alt="A Social Toolkit Logo"
              width={48}
              height={32}
              className="object-contain"
              priority
            />
          </div>
          <CardTitle className="text-2xl font-display font-bold text-charcoal-900">
            A Social Toolkit
          </CardTitle>
          <CardDescription className="text-xs text-charcoal-500">
            {activeTab === 'register'
              ? 'Create your host account and select your plan'
              : 'Sign in to manage your celebrations & invitations'}
          </CardDescription>

          {/* Email Authentication Pill */}
          <div className="mt-3.5 p-1 bg-surface-warm/80 rounded-xl border border-surface-border/60 flex items-center justify-center">
            <div className="w-full py-2 px-3 rounded-lg bg-white border border-brand-200/80 shadow-xs flex items-center justify-center gap-2 text-xs font-semibold text-brand-700">
              <Mail className="w-4 h-4 text-brand-600" />
              <span>Continue with Email</span>
            </div>
          </div>

          {/* Action Tabs: Create Account vs Sign In */}
          <div className="mt-3 p-0.5 bg-surface-warm/80 rounded-lg grid grid-cols-2 text-xs font-medium text-charcoal-500 border border-surface-border/60">
            <button
              type="button"
              onClick={() => handleTabSwitch('register')}
              className={cn(
                'py-2 rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5',
                activeTab === 'register'
                  ? 'bg-brand-600 text-white font-semibold shadow-xs'
                  : 'hover:text-charcoal-800'
              )}
            >
              <span>Create Account</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('login')}
              className={cn(
                'py-2 rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5',
                activeTab === 'login'
                  ? 'bg-brand-600 text-white font-semibold shadow-xs'
                  : 'hover:text-charcoal-800'
              )}
            >
              <span>Sign In</span>
            </button>
          </div>
        </CardHeader>

        <CardContent className="pt-2">
          {generalError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{generalError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {activeTab === 'register' && (
              <Input
                label="Full Name"
                type="text"
                placeholder="e.g. Priya Sharma"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                  if (generalError) setGeneralError('');
                }}
                error={nameError}
                autoComplete="name"
                autoFocus
              />
            )}

            <Input
              label={activeTab === 'register' ? 'Email Address' : 'Registered Email Address'}
              type="email"
              placeholder="priya@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError('');
                if (generalError) setGeneralError('');
              }}
              error={emailError}
              helperText="We will send a 5-digit verification code to your email."
              autoComplete="email"
              autoFocus={activeTab === 'login'}
            />

            {activeTab === 'register' && (
              <div className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7DEC9] space-y-3 text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#380C19]">
                  Privacy &amp; Consent Preferences
                </p>

                {/* A. Mandatory Privacy Policy */}
                <div>
                  <label className="flex items-start gap-2.5 text-xs text-charcoal-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={privacyPolicyAccepted}
                      onChange={(e) => {
                        setPrivacyPolicyAccepted(e.target.checked);
                        if (privacyError) setPrivacyError('');
                        if (generalError) setGeneralError('');
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-charcoal-300 text-brand-600 focus:ring-brand-500 shrink-0 cursor-pointer"
                    />
                    <span>
                      I have read and agree to the{' '}
                      <Link
                        href="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-700 font-semibold underline hover:text-brand-800"
                      >
                        Privacy Policy
                      </Link>
                      . <span className="text-rose-600 font-semibold">*</span>
                    </span>
                  </label>
                  {privacyError && (
                    <p className="mt-1 ml-6 text-[11px] text-rose-600 font-medium">{privacyError}</p>
                  )}
                </div>

                {/* B. Mandatory Terms & Conditions */}
                <div>
                  <label className="flex items-start gap-2.5 text-xs text-charcoal-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => {
                        setTermsAccepted(e.target.checked);
                        if (termsError) setTermsError('');
                        if (generalError) setGeneralError('');
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-charcoal-300 text-brand-600 focus:ring-brand-500 shrink-0 cursor-pointer"
                    />
                    <span>
                      I have read and agree to the{' '}
                      <Link
                        href="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-700 font-semibold underline hover:text-brand-800"
                      >
                        Terms &amp; Conditions
                      </Link>
                      . <span className="text-rose-600 font-semibold">*</span>
                    </span>
                  </label>
                  {termsError && (
                    <p className="mt-1 ml-6 text-[11px] text-rose-600 font-medium">{termsError}</p>
                  )}
                </div>

                {/* C. Separate Contact Data Processing Consent */}
                <div className="pt-2 border-t border-[#E7DEC9]/80">
                  <label className="flex items-start gap-2.5 text-xs text-charcoal-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contactConsentGranted}
                      onChange={(e) => setContactConsentGranted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-charcoal-300 text-brand-600 focus:ring-brand-500 shrink-0 cursor-pointer"
                    />
                    <span>
                      I consent to A Social Toolkit accessing and processing my contact information for managing event guest lists and invitations.
                    </span>
                  </label>
                  <p className="mt-1 ml-6 text-[11px] text-charcoal-500 leading-relaxed">
                    Needed only if you choose to import or store guest contacts. Never sold or used for promotional marketing, and can be withdrawn anytime in Settings.
                  </p>
                </div>

                {/* D. Optional Promotional Updates */}
                <div className="pt-2 border-t border-[#E7DEC9]/80">
                  <label className="flex items-start gap-2.5 text-xs text-charcoal-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={promotionalConsentGranted}
                      onChange={(e) => setPromotionalConsentGranted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-charcoal-300 text-brand-600 focus:ring-brand-500 shrink-0 cursor-pointer"
                    />
                    <span>
                      I would like to receive product updates and promotional announcements from A Social Toolkit (Optional).
                    </span>
                  </label>
                </div>
              </div>
            )}

            <Button type="submit" className="w-full mt-2" size="md" isLoading={loading}>
              <Mail className="w-4 h-4 mr-2" />
              <span>
                {activeTab === 'register' ? 'Register with Email' : 'Send Verification Code'}
              </span>
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </form>

          <div className="mt-4 text-center">
            {activeTab === 'register' ? (
              <p className="text-xs text-charcoal-500">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => handleTabSwitch('login')}
                  className="text-brand-600 font-semibold hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </p>
            ) : (
              <p className="text-xs text-charcoal-500">
                Don&apos;t have an account yet?{' '}
                <button
                  type="button"
                  onClick={() => handleTabSwitch('register')}
                  className="text-brand-600 font-semibold hover:underline cursor-pointer"
                >
                  Create Account
                </button>
              </p>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-surface-border text-center text-xs text-charcoal-500 space-y-2">
            <p className="flex items-center justify-center font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600 mr-1.5" />
              Isolated multi-tenant account security
            </p>
            <p className="text-[11px] text-charcoal-400">
              Review our{' '}
              <Link href="/privacy" className="text-brand-700 hover:underline font-medium">
                Privacy Policy
              </Link>{' '}
              and{' '}
              <Link href="/terms" className="text-brand-700 hover:underline font-medium">
                Terms &amp; Conditions
              </Link>
              .
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
