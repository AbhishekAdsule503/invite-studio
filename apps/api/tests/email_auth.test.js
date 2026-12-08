import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import mailService from '../src/services/mail.service.js';
import eventService from '../src/services/event.service.js';
import invitationService from '../src/services/invitation.service.js';

test('Email OTP Exclusive Authentication & DLT Migration Test Suite', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1/auth`;
  const apiBase = `http://127.0.0.1:${port}/api/v1`;

  const regEmail = 'new_dlt_user_2026@example.com';
  const existingEmail = 'existing_dlt_user_2026@example.com';
  const phoneOnlyMobile = '+919998887766';
  const migrationEmail = 'linked_migrated_user@example.com';
  const tenantBEmail = 'tenant_b_user_2026@example.com';

  const regIdentifier = `email:${regEmail}`;
  const existIdentifier = `email:${existingEmail}`;
  const migIdentifier = `email:${migrationEmail}`;
  const tenantBIdentifier = `email:${tenantBEmail}`;

  let latestSentOtp = '';

  // Intercept mailService to capture OTPs and ensure no external emails are dispatched
  const originalSend = mailService.sendOtpEmail;
  mailService.sendOtpEmail = async ({ to, otp }) => {
    latestSentOtp = otp;
    return { success: true, messageId: `<test-${Date.now()}@brevo.test>` };
  };

  // Pre-test cleanup
  await prisma.otpChallenge.deleteMany({
    where: {
      mobile: {
        in: [regIdentifier, existIdentifier, migIdentifier, tenantBIdentifier, phoneOnlyMobile]
      }
    }
  });
  await prisma.user.deleteMany({
    where: {
      email: {
        in: [regEmail, existingEmail, migrationEmail, tenantBEmail]
      }
    }
  });
  await prisma.user.deleteMany({
    where: {
      mobile: phoneOnlyMobile
    }
  });

  t.after(async () => {
    mailService.sendOtpEmail = originalSend;
    await prisma.otpChallenge.deleteMany({
      where: {
        mobile: {
          in: [regIdentifier, existIdentifier, migIdentifier, tenantBIdentifier, phoneOnlyMobile]
        }
      }
    });
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [regEmail, existingEmail, migrationEmail, tenantBEmail]
        }
      }
    });
    await prisma.user.deleteMany({
      where: {
        mobile: phoneOnlyMobile
      }
    });
    await new Promise((resolve) => server.close(resolve));
  });

  let userAToken = '';
  let userARefreshToken = '';
  let userAId = '';

  // 1. Mobile OTP endpoints are strictly disabled and return 410 Gone
  await t.test('1. Mobile OTP endpoints (send-otp & verify-otp) return 410 Gone with MOBILE_AUTH_DISABLED', async () => {
    const endpoints = [
      { path: '/send-otp', body: { mobile: '+919876543210' } },
      { path: '/verify-otp', body: { mobile: '+919876543210', otp: '12345' } },
      { path: '/send-mobile-otp', body: { mobile: '+919876543210' } },
      { path: '/verify-mobile-otp', body: { mobile: '+919876543210', otp: '12345' } }
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ep.body)
      });

      assert.strictEqual(res.status, 410, `${ep.path} must return HTTP 410 Gone`);
      const body = await res.json();
      assert.strictEqual(body.success, false);
      assert.strictEqual(body.code, 'MOBILE_AUTH_DISABLED');
      assert.ok(body.error.includes('temporarily unavailable') || body.error.includes('DLT'));
    }
  });

  // 2. New user registration with Email OTP
  await t.test('2. New user registration: Sends Email OTP and verifies account without SMS', async () => {
    // Step A: Request Email OTP for registration
    const sendRes = await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: regEmail,
        name: 'Siddharth Rao',
        isRegistration: true,
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: true,
          promotionalConsentGranted: false
        }
      })
    });

    assert.strictEqual(sendRes.status, 200);
    const sendBody = await sendRes.json();
    assert.strictEqual(sendBody.success, true);
    assert.strictEqual(sendBody.email, regEmail);
    assert.strictEqual(typeof sendBody.resendCooldownSeconds, 'number');
    assert.strictEqual(sendBody.demoOtp, undefined, 'Demo OTP must never be returned');

    assert.ok(latestSentOtp, 'Must have received generated OTP in mailService stub');
    assert.strictEqual(latestSentOtp.length, 5);

    // Verify DB challenge was hashed
    const challenge = await prisma.otpChallenge.findFirst({
      where: { mobile: regIdentifier },
      orderBy: { createdAt: 'desc' }
    });
    assert.ok(challenge);
    assert.notStrictEqual(challenge.hashedOtp, latestSentOtp);
    assert.ok(challenge.hashedOtp.startsWith('$2'));

    // Step B: Verify Email OTP and create account
    const verifyRes = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: regEmail,
        otp: latestSentOtp,
        name: 'Siddharth Rao',
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: true,
          promotionalConsentGranted: false
        }
      })
    });

    assert.strictEqual(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyBody.success, true);
    assert.strictEqual(verifyBody.isNewUser, true);
    assert.strictEqual(verifyBody.user.email, regEmail);
    assert.strictEqual(verifyBody.user.name, 'Siddharth Rao');
    assert.ok(verifyBody.user.emailVerifiedAt, 'emailVerifiedAt must be populated');
    assert.ok(verifyBody.accessToken, 'Access token must be returned');
    assert.ok(verifyBody.refreshToken, 'Refresh token must be returned');

    userAToken = verifyBody.accessToken;
    userARefreshToken = verifyBody.refreshToken;
    userAId = verifyBody.user.id;
  });

  // 3. Existing user login with Email OTP
  await t.test('3. Existing user login: Sends OTP and logs into existing account without SMS', async () => {
    // Clear cooldown threshold from registration step for isolated test run
    await prisma.otpChallenge.deleteMany({ where: { mobile: regIdentifier } });

    // Step A: Request OTP for existing registered user
    const sendRes = await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: regEmail,
        isRegistration: false
      })
    });

    assert.strictEqual(sendRes.status, 200);
    assert.ok(latestSentOtp);

    // Step B: Verify OTP
    const verifyRes = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: regEmail,
        otp: latestSentOtp
      })
    });

    assert.strictEqual(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyBody.success, true);
    assert.strictEqual(verifyBody.isNewUser, false, 'Existing user must not be marked as new');
    assert.strictEqual(verifyBody.user.id, userAId, 'Must log into exact same account ID');
  });

  // 4. Incorrect email OTP fails with 400 and increments attempts
  await t.test('4. Incorrect email OTP is rejected with 400 and increments attempt count', async () => {
    // Send fresh OTP
    await prisma.otpChallenge.deleteMany({ where: { mobile: regIdentifier } });
    await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail })
    });

    const res = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, otp: '00000' })
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.ok(body.error.includes('Invalid verification code'));

    const challenge = await prisma.otpChallenge.findFirst({
      where: { mobile: regIdentifier },
      orderBy: { createdAt: 'desc' }
    });
    assert.strictEqual(challenge.attempts, 1);
  });

  // 5. Expired email OTP fails with 400
  await t.test('5. Expired email OTP is rejected with 400', async () => {
    // Set expiresAt to past
    await prisma.otpChallenge.updateMany({
      where: { mobile: regIdentifier },
      data: { expiresAt: new Date(Date.now() - 60000) }
    });

    const res = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, otp: latestSentOtp })
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.ok(body.error.includes('expired'));
  });

  // 6. Resend cooldown enforces 60 seconds
  await t.test('6. Email OTP resend within 60-second cooldown fails with 429', async () => {
    // Clean and issue a fresh challenge
    await prisma.otpChallenge.deleteMany({ where: { mobile: regIdentifier } });
    const firstRes = await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail })
    });
    assert.strictEqual(firstRes.status, 200);

    // Immediate second call
    const secondRes = await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail })
    });

    assert.strictEqual(secondRes.status, 429);
    const body = await secondRes.json();
    assert.strictEqual(body.success, false);
    assert.ok(body.error.includes('Please wait'));
  });

  // 7. Maximum verification attempts (5 failed attempts triggers 429)
  await t.test('7. Maximum 5 failed verification attempts triggers 429 rate lock', async () => {
    await prisma.otpChallenge.deleteMany({ where: { mobile: regIdentifier } });
    await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail })
    });

    // Make 5 wrong attempts
    for (let i = 0; i < 5; i++) {
      await fetch(`${baseUrl}/verify-email-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail, otp: '11111' })
      });
    }

    // 6th attempt should return 429
    const lockRes = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, otp: latestSentOtp })
    });

    assert.strictEqual(lockRes.status, 429);
    const lockBody = await lockRes.json();
    assert.strictEqual(lockBody.success, false);
    assert.ok(lockBody.error.includes('Maximum verification attempts exceeded'));
  });

  // 8. Safe Migration: Existing phone-only user is not locked out and links email
  await t.test('8. Safe Account Migration: Existing phone-only user links verified email and preserves all data', async () => {
    // Create an existing phone-only user in PostgreSQL
    const phoneOnlyUser = await prisma.user.create({
      data: {
        mobile: phoneOnlyMobile,
        email: null,
        name: 'Aditya Birla',
        role: 'HOST',
        isActive: true
      }
    });

    // Attach an event to this phone-only user
    const userEvent = await prisma.event.create({
      data: {
        userId: phoneOnlyUser.id,
        name: 'Aditya Grand Wedding Reception',
        eventType: 'WEDDING',
        eventDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        venue: 'Taj Mahal Palace, Mumbai'
      }
    });

    // User initiates email verification with linkMobile option
    const sendRes = await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: migrationEmail,
        isRegistration: false,
        linkMobile: phoneOnlyMobile
      })
    });
    assert.strictEqual(sendRes.status, 200);

    // Verify Email OTP with linkMobile
    const verifyRes = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: migrationEmail,
        otp: latestSentOtp,
        linkMobile: phoneOnlyMobile
      })
    });

    assert.strictEqual(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyBody.success, true);
    assert.strictEqual(verifyBody.isNewUser, false);
    assert.strictEqual(verifyBody.user.id, phoneOnlyUser.id, 'User ID must be preserved');
    assert.strictEqual(verifyBody.user.mobile, phoneOnlyMobile, 'Mobile number must be preserved');
    assert.strictEqual(verifyBody.user.email, migrationEmail, 'Verified email must now be linked');
    assert.ok(verifyBody.user.emailVerifiedAt, 'Email must be marked verified');

    // Verify existing event is still attached to the account
    const existingEvents = await prisma.event.findMany({
      where: { userId: phoneOnlyUser.id }
    });
    assert.strictEqual(existingEvents.length, 1);
    assert.strictEqual(existingEvents[0].id, userEvent.id);
  });

  // 9. Non-auth mobile functionality: Guest mobile numbers remain 100% functional
  await t.test('9. Non-auth functionality: Guest mobile numbers and WhatsApp invitations remain intact', async () => {
    // Create an event for User A
    const event = await eventService.createEvent(userAId, {
      name: 'Celebration 2026',
      eventType: 'BIRTHDAY',
      eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      venue: 'Oberoi Suite'
    });

    // Add guest with mobile number
    const guestResult = await eventService.addNewGuestToEvent(userAId, event.id, {
      name: 'Rohan Mehra',
      whatsappNumber: '+919876543210',
      relation: 'Friend'
    });

    assert.ok(guestResult.eventGuest);
    assert.strictEqual(guestResult.eventGuest.whatsappNumber, '+919876543210');

    // Generate invitation with WhatsApp shareable token
    const invRes = await invitationService.generateInvitations(userAId, {
      eventId: event.id,
      eventGuestIds: [guestResult.eventGuest.id]
    });

    assert.strictEqual(invRes.generatedCount, 1);
    const listRes = await invitationService.listInvitations(userAId, { eventId: event.id });
    assert.strictEqual(listRes.invitations.length, 1);
    assert.ok(listRes.invitations[0].token);
    assert.strictEqual(listRes.invitations[0].eventGuest.whatsappNumber, '+919876543210');
  });

  // 10. Tenant isolation & JWT authentication
  await t.test('10. Multi-tenant isolation: User B with valid Email OTP token cannot access User A resources', async () => {
    // Register User B via Email OTP
    await fetch(`${baseUrl}/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: tenantBEmail,
        name: 'Tenant B User',
        isRegistration: true,
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: false
        }
      })
    });

    const verifyB = await fetch(`${baseUrl}/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: tenantBEmail,
        otp: latestSentOtp,
        name: 'Tenant B User',
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: false
        }
      })
    });
    const bodyB = await verifyB.json();
    const tokenB = bodyB.accessToken;

    // Verify /auth/me returns User B's profile
    const meRes = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(meRes.status, 200);
    const meBody = await meRes.json();
    assert.strictEqual(meBody.user.email, tenantBEmail);

    // Verify User B cannot access User A's events
    const eventsRes = await fetch(`${apiBase}/events`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    const eventsBody = await eventsRes.json();
    assert.strictEqual(eventsBody.events.length, 0, 'User B must see zero of User A events');
  });

  // 11. Refresh token flow
  await t.test('11. Refresh token exchange issues new access token', async () => {
    const res = await fetch(`${baseUrl}/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: userARefreshToken })
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.ok(body.accessToken);
    assert.ok(body.refreshToken);
  });
});
