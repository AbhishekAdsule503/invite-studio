'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, ArrowLeft, Mail, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import { authService } from '@/services/auth.service';
import { useAuth } from '@/features/auth/AuthContext';

function VerifyOtpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get('email') || '';

  const { login } = useAuth();

  const [email, setEmail] = useState(emailParam);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');
  const [countdown, setCountdown] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const stored = sessionStorage.getItem('pending_registration');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed.otpSentAt) {
            const elapsed = Math.floor((Date.now() - parsed.otpSentAt) / 1000);
            const cooldown = parsed.cooldownSeconds || 60;
            return Math.max(0, cooldown - elapsed);
          }
        } catch {
          // ignore parse errors
        }
      }
    }
    return 60;
  });

  useEffect(() => {
    if (!email && typeof window !== 'undefined') {
      const stored = sessionStorage.getItem('pending_registration');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed.email) {
            setEmail(parsed.email);
          }
        } catch {
          // ignore parse error
        }
      }
    }
  }, [email]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (otp.length !== 5) {
      setError('Please enter the complete 5-digit verification code');
      return;
    }

    if (!email) {
      setError('Missing email address. Please return to the login page and re-enter your email.');
      return;
    }

    setLoading(true);
    try {
      let regData: {
        name?: string;
        email?: string;
        isRegistration?: boolean;
        consents?: {
          privacyPolicyAccepted: boolean;
          termsAccepted: boolean;
          contactConsentGranted: boolean;
          promotionalConsentGranted: boolean;
        };
      } | null = null;
      if (typeof window !== 'undefined') {
        const stored = sessionStorage.getItem('pending_registration');
        if (stored) {
          try {
            regData = JSON.parse(stored);
          } catch {
            // Ignore parse errors
          }
        }
      }

      const response = await authService.verifyEmailOtp(email, otp, {
        name: regData?.name,
        consents: regData?.consents
      });

      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('pending_registration');
      }

      login(response.accessToken, response.refreshToken, response.user);

      // Check if profile is complete (requires name)
      if (response.user.isProfileComplete === false || !response.user.name) {
        router.push('/complete-profile');
      } else if (response.isNewUser || !response.user.hasActivePaidSubscription) {
        // Newly registered or unpaid users are directed to subscription plan selection
        if (response.user.subscription?.plan?.code === 'FREE' && !response.isNewUser) {
          // Existing Free users retain login access to billing and read-only existing data
          router.push('/dashboard');
        } else {
          router.push('/subscription/plans');
        }
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (err instanceof Error ? err.message : 'Verification failed');
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || resending || !email) return;
    setError('');
    setResendSuccess('');
    setResending(true);
    try {
      let regData: {
        name?: string;
        isRegistration?: boolean;
        consents?: {
          privacyPolicyAccepted: boolean;
          termsAccepted: boolean;
          contactConsentGranted: boolean;
          promotionalConsentGranted: boolean;
        };
      } | null = null;
      if (typeof window !== 'undefined') {
        const stored = sessionStorage.getItem('pending_registration');
        if (stored) {
          try {
            regData = JSON.parse(stored);
          } catch {
            // Ignore parse errors
          }
        }
      }

      const res = await authService.sendEmailOtp(email, {
        name: regData?.name,
        isRegistration: regData?.isRegistration,
        consents: regData?.consents
      });
      const newCooldown = res.resendCooldownSeconds || 60;
      setCountdown(newCooldown);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          'pending_registration',
          JSON.stringify({
            ...(regData || {}),
            email,
            otpSentAt: Date.now(),
            cooldownSeconds: newCooldown
          })
        );
      }
      setResendSuccess('A new 5-digit verification code has been dispatched to your email.');
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (err instanceof Error ? err.message : 'Failed to resend code');
      setError(errorMsg);
    } finally {
      setResending(false);
    }
  };

  return (
    <Card className="w-full max-w-md shadow-lg border-surface-border bg-surface-card">
      <CardHeader className="text-center">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-center text-brand-600 mb-3 shadow-xs">
          <Mail className="w-6 h-6" />
        </div>
        <CardTitle className="text-2xl font-display font-bold text-charcoal-900">
          Verify Your Email
        </CardTitle>
        <CardDescription className="text-xs text-charcoal-500">
          We sent a 5-digit verification code to{' '}
          <span className="font-semibold text-charcoal-800 break-all">{email || 'your email'}</span>
          <span className="block mt-0.5 text-charcoal-400">Valid for 5 minutes. Check inbox or spam folder.</span>
        </CardDescription>
      </CardHeader>

      <CardContent>
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <Input
            label="Verification Code (5 Digits)"
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={otp}
            onChange={(e) => {
              setOtp(e.target.value.replace(/\D/g, ''));
              if (error) setError('');
            }}
            error={error ? ' ' : undefined}
            helperText="Enter the 5-digit code delivered to your email"
            className="text-center text-2xl tracking-[0.35em] font-mono font-bold"
            autoFocus
          />

          {resendSuccess && (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{resendSuccess}</span>
            </div>
          )}

          <Button type="submit" className="w-full" size="md" isLoading={loading}>
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Verify &amp; Continue
          </Button>
        </form>

        <div className="mt-6 pt-4 border-t border-surface-border flex items-center justify-between text-xs text-charcoal-500">
          <Link href="/login" className="flex items-center text-brand-600 hover:text-brand-800 font-medium cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5 mr-1" />
            Change Email
          </Link>

          <button
            type="button"
            disabled={countdown > 0 || resending}
            onClick={handleResend}
            className={cn(
              'font-semibold flex items-center gap-1.5 transition-colors',
              countdown > 0 || resending
                ? 'opacity-50 cursor-not-allowed pointer-events-none text-charcoal-400'
                : 'text-brand-600 hover:text-brand-800 cursor-pointer'
            )}
            aria-disabled={countdown > 0 || resending}
          >
            {resending && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            {resending
              ? 'Sending OTP...'
              : countdown > 0
              ? `Resend OTP in ${countdown}s`
              : 'Resend OTP'}
          </button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function VerifyOtpPage() {
  return (
    <div className="flex-1 flex items-center justify-center p-3 sm:p-6 my-auto">
      <Suspense fallback={<div className="text-sm text-charcoal-500">Loading verification...</div>}>
        <VerifyOtpContent />
      </Suspense>
    </div>
  );
}
