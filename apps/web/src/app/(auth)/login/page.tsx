'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, ArrowRight, ShieldCheck, Sparkles, PhoneCall, AlertCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import { authService } from '@/services/auth.service';

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function isValidIndianMobile(val: string): boolean {
  const cleaned = val.replace(/[\s-]/g, '');
  return /^(?:\+91|91|0)?[6-9]\d{9}$/.test(cleaned);
}

export default function LoginPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'register' | 'login'>('register');

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [showLinkMobile, setShowLinkMobile] = useState(false);
  const [linkMobile, setLinkMobile] = useState('');

  // Field error states
  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [linkMobileError, setLinkMobileError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [loading, setLoading] = useState(false);

  const resetErrors = () => {
    setNameError('');
    setEmailError('');
    setLinkMobileError('');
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
    const cleanLinkMobile = linkMobile.trim();

    let hasError = false;

    if (activeTab === 'register') {
      if (!cleanName || cleanName.length < 2) {
        setNameError('Full name must be at least 2 characters');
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

    if (showLinkMobile && cleanLinkMobile) {
      if (!isValidIndianMobile(cleanLinkMobile)) {
        setLinkMobileError('Please enter a valid 10-digit Indian phone number (e.g. 9876543210)');
        hasError = true;
      }
    }

    if (hasError) return;

    setLoading(true);
    try {
      const response = await authService.sendEmailOtp(cleanEmail, {
        name: cleanName || undefined,
        isRegistration: activeTab === 'register',
        linkMobile: showLinkMobile && cleanLinkMobile ? cleanLinkMobile : undefined
      });

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          'pending_registration',
          JSON.stringify({
            name: cleanName,
            email: cleanEmail,
            linkMobile: showLinkMobile && cleanLinkMobile ? cleanLinkMobile : undefined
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
    <div className="flex-1 flex items-center justify-center p-4 sm:p-6 my-auto">
      <Card className="w-full max-w-md shadow-lg border-surface-border bg-surface-card">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-center text-brand-600 mb-3 shadow-xs">
            <Sparkles className="w-6 h-6" />
          </div>
          <CardTitle className="text-2xl font-display font-bold text-charcoal-900">
            INVITE STUDIO
          </CardTitle>
          <CardDescription className="text-xs text-charcoal-500">
            {activeTab === 'register'
              ? 'Create your host account and select your plan'
              : 'Sign in to manage your celebrations & invitations'}
          </CardDescription>

          {/* DLT Telecom Temporary Notice Banner */}
          <div className="mt-3.5 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200/90 text-left flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-[11px] text-amber-900 leading-relaxed">
              <span className="font-semibold text-amber-950">Email Verification Active:</span> Mobile OTP is temporarily unavailable pending telecom DLT registration. All registration and sign-ins use secure <strong>Email OTP</strong>.
            </div>
          </div>

          {/* Action Tabs: Register vs Sign In */}
          <div className="mt-3.5 p-0.5 bg-surface-warm/80 rounded-lg grid grid-cols-2 text-xs font-medium text-charcoal-500 border border-surface-border/60">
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

            {/* Optional Phone-Only Account Migration / Linking Accordion */}
            <div className="pt-1">
              {!showLinkMobile ? (
                <button
                  type="button"
                  onClick={() => setShowLinkMobile(true)}
                  className="text-[11px] text-brand-600 hover:text-brand-800 font-medium cursor-pointer flex items-center gap-1"
                >
                  <PhoneCall className="w-3 h-3" />
                  <span>Previously registered with a mobile number? Link your account</span>
                </button>
              ) : (
                <div className="p-3 bg-surface-warm/60 border border-surface-border rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-charcoal-800 flex items-center gap-1">
                      <PhoneCall className="w-3.5 h-3.5 text-brand-600" />
                      Link Existing Phone Account
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLinkMobile(false);
                        setLinkMobile('');
                        setLinkMobileError('');
                      }}
                      className="text-[10px] text-charcoal-400 hover:text-charcoal-700 underline cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  <p className="text-[11px] text-charcoal-500 leading-snug">
                    Enter the phone number you previously signed up with. We will securely link your celebrations and subscription to your verified email.
                  </p>
                  <Input
                    label="Previous Mobile Number"
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={linkMobile}
                    onChange={(e) => {
                      setLinkMobile(e.target.value);
                      if (linkMobileError) setLinkMobileError('');
                    }}
                    error={linkMobileError}
                  />
                </div>
              )}
            </div>

            <Button type="submit" className="w-full mt-2" size="md" isLoading={loading}>
              <Mail className="w-4 h-4 mr-2" />
              <span>
                {activeTab === 'register' ? 'Register with Email' : 'Send Email Verification Code'}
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
              By continuing, you agree to INVITE STUDIO&apos;s privacy terms and host policies.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
