import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import { config } from '../src/config/env.js';
import authService from '../src/services/auth.service.js';
import otpService from '../src/services/otp.service.js';
import subscriptionService from '../src/services/subscription.service.js';
import razorpayProvider from '../src/services/payments/razorpayProvider.js';

function signJwt(user) {
  return jwt.sign(
    { userId: user.id, mobile: user.mobile || null, email: user.email || null, role: user.role },
    config.jwt.accessSecret,
    { expiresIn: '1h' }
  );
}

function signWebhook(rawBody) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || 'sandbox_razorpay_secret_test_key';
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

test('Production Subscription & Payment Enforcement Audit Suite', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const ts = Date.now();
  const createdUserIds = [];
  const createdAuditIds = [];

  // Load real DB plans
  const [personalPlan, familyPlan, familyPlusPlan, freePlan] = await Promise.all([
    prisma.subscriptionPlan.findUnique({ where: { code: 'PERSONAL' } }),
    prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY' } }),
    prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY_PLUS' } }),
    prisma.subscriptionPlan.findUnique({ where: { code: 'FREE' } })
  ]);

  assert.ok(personalPlan && familyPlan && familyPlusPlan, 'All 3 paid plans must exist in DB');

  t.after(async () => {
    try {
      if (createdAuditIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            OR: [
              { actorId: { in: createdUserIds } },
              { resourceId: { startsWith: `evt_audit_${ts}` } }
            ]
          }
        });
        await prisma.automatedWhatsAppLog.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.workspaceMember.deleteMany({
          where: {
            OR: [
              { workspaceId: { in: createdUserIds } },
              { userId: { in: createdUserIds } }
            ]
          }
        });
        await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: createdUserIds } } } });
        await prisma.invitation.deleteMany({ where: { event: { userId: { in: createdUserIds } } } });
        await prisma.event.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.guest.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.invitationTemplate.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.subscriptionHistory.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.paymentTransaction.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.userSubscription.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // Helper to register a fresh user via Email OTP without payment
  async function registerFreshUser(prefix) {
    const email = `${prefix}_${ts}@example.com`;
    const origVerify = otpService.verifyEmailOtp;
    otpService.verifyEmailOtp = async () => true;
    try {
      const authRes = await authService.verifyEmailOtpAndLogin(email, '12345', {
        name: `${prefix} Host`,
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: true
        }
      });
      createdUserIds.push(authRes.user.id);
      return authRes;
    } finally {
      otpService.verifyEmailOtp = origVerify;
    }
  }

  // -------------------------------------------------------------------------
  // 1. Registration without payment & catalog verification
  // -------------------------------------------------------------------------
  let unpaidAuth;
  await t.test('1. Registration without payment gives ZERO paid entitlements & catalog exposes only 3 paid plans', async () => {
    unpaidAuth = await registerFreshUser('unpaid');
    assert.strictEqual(unpaidAuth.isNewUser, true);
    assert.strictEqual(unpaidAuth.user.subscription, null);
    assert.strictEqual(unpaidAuth.user.hasActivePaidSubscription, false);

    // Check /auth/me confirms no paid subscription
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${unpaidAuth.accessToken}` }
    });
    assert.strictEqual(meRes.status, 200);
    const meBody = await meRes.json();
    assert.strictEqual(meBody.user.subscription, null);
    assert.strictEqual(meBody.user.hasActivePaidSubscription, false);

    // Check public catalog returns ONLY Personal (99), Family (199), Family Plus (399)
    const plansRes = await fetch(`${baseUrl}/subscriptions/plans`);
    assert.strictEqual(plansRes.status, 200);
    const plansBody = await plansRes.json();
    assert.strictEqual(plansBody.plans.length, 3);
    assert.deepStrictEqual(plansBody.plans.map((p) => p.code), ['PERSONAL', 'FAMILY', 'FAMILY_PLUS']);
    assert.strictEqual(plansBody.plans.find((p) => p.code === 'PERSONAL').priceMonthly, 9900);
    assert.strictEqual(plansBody.plans.find((p) => p.code === 'FAMILY').priceMonthly, 19900);
    assert.strictEqual(plansBody.plans.find((p) => p.code === 'FAMILY_PLUS').priceMonthly, 39900);

    // Order creation for Free plan must be rejected
    if (freePlan) {
      const freeOrderRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${unpaidAuth.accessToken}` },
        body: JSON.stringify({ planId: freePlan.id, billingCycle: 'MONTHLY' })
      });
      assert.strictEqual(freeOrderRes.status, 404);
    }
  });

  // -------------------------------------------------------------------------
  // 2. Direct API calls without active subscription (all bypass vectors blocked)
  // -------------------------------------------------------------------------
  await t.test('2. Direct API calls without active subscription are blocked (including switch-plan & uploads)', async () => {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${unpaidAuth.accessToken}`
    };

    // Bypass vector: POST /subscriptions/switch-plan must be blocked (403 PAYMENT_REQUIRED)
    const switchRes = await fetch(`${baseUrl}/subscriptions/switch-plan`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planCode: 'FAMILY_PLUS' })
    });
    assert.strictEqual(switchRes.status, 403);
    const switchBody = await switchRes.json();
    assert.strictEqual(switchBody.code, 'PAYMENT_REQUIRED');

    // Create guest blocked
    const guestRes = await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fullName: 'Test Guest', whatsappNumber: '+919876501111' })
    });
    assert.strictEqual(guestRes.status, 403);

    // Export guests blocked
    const exportRes = await fetch(`${baseUrl}/guests/export`, { headers });
    assert.strictEqual(exportRes.status, 403);

    // Download Excel template blocked
    const tplDlRes = await fetch(`${baseUrl}/guests/template`, { headers });
    assert.strictEqual(tplDlRes.status, 403);

    // Create event blocked
    const eventRes = await fetch(`${baseUrl}/events`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Bypass Event',
        eventType: 'BIRTHDAY',
        eventDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        venue: 'Test Venue'
      })
    });
    assert.strictEqual(eventRes.status, 403);

    // Generate invitation campaign links blocked
    const invRes = await fetch(`${baseUrl}/invitations`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ eventId: 'non-existent-id' })
    });
    assert.strictEqual(invRes.status, 403);

    // Template upload (with multipart image) blocked BEFORE upload
    const form = new FormData();
    form.append('image', new Blob([Buffer.from('fake-png-bytes')], { type: 'image/png' }), 'test.png');
    const uploadRes = await fetch(`${baseUrl}/templates/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${unpaidAuth.accessToken}` },
      body: form
    });
    assert.strictEqual(uploadRes.status, 403);

    // Reminders blocked
    const remRes = await fetch(`${baseUrl}/reminders/upcoming`, { headers });
    assert.strictEqual(remRes.status, 403);
    const remSetRes = await fetch(`${baseUrl}/reminders/settings`, { headers });
    assert.strictEqual(remSetRes.status, 403);

    // Workspace details should NOT crash (200 with plan NONE) and invite must be blocked (403)
    const wsRes = await fetch(`${baseUrl}/workspace`, { headers });
    assert.strictEqual(wsRes.status, 200);
    const wsBody = await wsRes.json();
    assert.strictEqual(wsBody.plan.code, 'NONE');

    const inviteRes = await fetch(`${baseUrl}/workspace/invite`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: 'member@example.com' })
    });
    assert.strictEqual(inviteRes.status, 403);
  });

  // -------------------------------------------------------------------------
  // 3. Invalid payment signature, failed payment & pending webhook do NOT activate
  // -------------------------------------------------------------------------
  await t.test('3. Invalid signature, failed payment & pending webhook do NOT activate subscription', async () => {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${unpaidAuth.accessToken}`
    };

    // Create order for Personal Monthly
    const orderRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId: personalPlan.id, billingCycle: 'MONTHLY' })
    });
    assert.strictEqual(orderRes.status, 200);
    const order = await orderRes.json();
    assert.strictEqual(order.amount, 9900);

    // 3a. Forged / invalid signature
    const badVerifyRes = await fetch(`${baseUrl}/subscriptions/verify-payment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId: order.orderId,
        paymentId: `pay_bad_${ts}`,
        signature: 'forged_invalid_signature_123456'
      })
    });
    assert.strictEqual(badVerifyRes.status, 400);
    const subAfterBad = await prisma.userSubscription.findUnique({ where: { userId: unpaidAuth.user.id } });
    assert.strictEqual(subAfterBad, null);

    // 3b. Pending webhook (payment.authorized - authorized but NOT captured)
    const orderRes2 = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId: personalPlan.id, billingCycle: 'MONTHLY' })
    });
    const order2 = await orderRes2.json();

    const pendingPayload = JSON.stringify({
      event_id: `evt_audit_${ts}_pending`,
      event: 'payment.authorized',
      payload: {
        payment: {
          entity: {
            id: `pay_auth_${ts}`,
            order_id: order2.orderId,
            status: 'authorized',
            amount: 9900,
            currency: 'INR'
          }
        }
      }
    });
    const pendingWhRes = await fetch(`${baseUrl}/subscriptions/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signWebhook(pendingPayload) },
      body: pendingPayload
    });
    assert.strictEqual(pendingWhRes.status, 200);
    const pendingWhBody = await pendingWhRes.json();
    assert.strictEqual(pendingWhBody.activated, false);
    assert.strictEqual(await prisma.userSubscription.findUnique({ where: { userId: unpaidAuth.user.id } }), null);

    // 3c. Checkout failure reporting + payment.failed webhook
    const failReportRes = await fetch(`${baseUrl}/subscriptions/record-failure`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ orderId: order2.orderId, reason: 'CARD_DECLINED', description: 'Bank declined' })
    });
    assert.strictEqual(failReportRes.status, 200);

    const failOrderRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId: personalPlan.id, billingCycle: 'MONTHLY' })
    });
    const failOrder = await failOrderRes.json();
    const failWhPayload = JSON.stringify({
      event_id: `evt_audit_${ts}_fail`,
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: `pay_fail_${ts}`,
            order_id: failOrder.orderId,
            error_description: 'Insufficient funds'
          }
        }
      }
    });
    const failWhRes = await fetch(`${baseUrl}/subscriptions/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signWebhook(failWhPayload) },
      body: failWhPayload
    });
    assert.strictEqual(failWhRes.status, 200);
    const failedTx = await prisma.paymentTransaction.findUnique({ where: { orderId: failOrder.orderId } });
    assert.strictEqual(failedTx.status, 'FAILED');
    assert.strictEqual(await prisma.userSubscription.findUnique({ where: { userId: unpaidAuth.user.id } }), null);

    // 3d. Invalid webhook signature rejected with 400
    const badWhRes = await fetch(`${baseUrl}/subscriptions/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'invalid_webhook_sig' },
      body: failWhPayload
    });
    assert.strictEqual(badWhRes.status, 400);
  });

  // -------------------------------------------------------------------------
  // 4. Successful Razorpay payment + Duplicate webhook idempotency
  // -------------------------------------------------------------------------
  await t.test('4. Valid Razorpay payment activates plan & duplicate webhook is idempotent', async () => {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${unpaidAuth.accessToken}`
    };

    // 4a. Verify payment signature activates PERSONAL Monthly
    const oRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId: personalPlan.id, billingCycle: 'MONTHLY' })
    });
    const order = await oRes.json();
    const paymentId = `pay_ok_${ts}`;
    const validSig = razorpayProvider.generateSandboxSignature(order.orderId, paymentId);

    const verifyRes = await fetch(`${baseUrl}/subscriptions/verify-payment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ orderId: order.orderId, paymentId, signature: validSig })
    });
    assert.strictEqual(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyBody.subscription.status, 'ACTIVE');
    assert.strictEqual(verifyBody.subscription.plan.code, 'PERSONAL');

    // Now creating a guest via API succeeds!
    const gRes = await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fullName: 'Verified Guest', whatsappNumber: '+919810011111' })
    });
    assert.strictEqual(gRes.status, 201);

    // 4b. Webhook activation + duplicate webhook deduplication on a second user
    const whAuth = await registerFreshUser('webhook_user');
    const whOrderRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${whAuth.accessToken}` },
      body: JSON.stringify({ planId: familyPlan.id, billingCycle: 'MONTHLY' })
    });
    const whOrder = await whOrderRes.json();

    const whPayload = JSON.stringify({
      event_id: `evt_audit_${ts}_captured`,
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_wh_cap_${ts}`,
            order_id: whOrder.orderId,
            status: 'captured',
            amount: 19900,
            currency: 'INR'
          }
        }
      }
    });
    const whSig = signWebhook(whPayload);

    const wh1 = await fetch(`${baseUrl}/subscriptions/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': whSig },
      body: whPayload
    });
    assert.strictEqual(wh1.status, 200);
    const whSub = await prisma.userSubscription.findUnique({
      where: { userId: whAuth.user.id },
      include: { plan: true }
    });
    assert.strictEqual(whSub.status, 'ACTIVE');
    assert.strictEqual(whSub.plan.code, 'FAMILY');

    // Duplicate webhook delivery
    const wh2 = await fetch(`${baseUrl}/subscriptions/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': whSig },
      body: whPayload
    });
    assert.strictEqual(wh2.status, 200);
    const wh2Body = await wh2.json();
    assert.strictEqual(wh2Body.alreadyProcessed, true);
    const histCount = await prisma.subscriptionHistory.count({ where: { userId: whAuth.user.id } });
    assert.strictEqual(histCount, 1);
  });

  // -------------------------------------------------------------------------
  // 5. Three Paid Plans Entitlements (Personal, Family, Family Plus)
  // -------------------------------------------------------------------------
  await t.test('5. Paid plan entitlements enforced for Personal, Family, and Family Plus via HTTP & service', async () => {
    const pAuth = await registerFreshUser('ent_personal');
    const fAuth = await registerFreshUser('ent_family');
    const fpAuth = await registerFreshUser('ent_famplus');
    const memberAuth = await registerFreshUser('ent_member');

    // Helper to activate a plan via genuine payment verification
    async function activateViaPayment(auth, plan, billingCycle = 'MONTHLY') {
      const oRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.accessToken}` },
        body: JSON.stringify({ planId: plan.id, billingCycle })
      });
      const o = await oRes.json();
      const pid = `pay_${plan.code}_${ts}_${Math.random().toString(36).slice(2, 6)}`;
      const sig = razorpayProvider.generateSandboxSignature(o.orderId, pid);
      const vRes = await fetch(`${baseUrl}/subscriptions/verify-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.accessToken}` },
        body: JSON.stringify({ orderId: o.orderId, paymentId: pid, signature: sig })
      });
      assert.strictEqual(vRes.status, 200);
    }

    await Promise.all([
      activateViaPayment(pAuth, personalPlan),
      activateViaPayment(fAuth, familyPlan),
      activateViaPayment(fpAuth, familyPlusPlan)
    ]);

    // PERSONAL: 2 campaigns/mo allowed, 3rd blocked; reminders blocked; import blocked; WA blocked; invite blocked
    const pHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${pAuth.accessToken}` };
    for (let i = 1; i <= 2; i++) {
      const ev = await fetch(`${baseUrl}/events`, {
        method: 'POST',
        headers: pHeaders,
        body: JSON.stringify({
          name: `Personal Event ${i}`,
          eventType: 'BIRTHDAY',
          eventDate: new Date(Date.now() + (5 + i) * 86400000).toISOString(),
          venue: 'Home'
        })
      });
      assert.strictEqual(ev.status, 201);
    }
    const pEv3 = await fetch(`${baseUrl}/events`, {
      method: 'POST',
      headers: pHeaders,
      body: JSON.stringify({
        name: 'Personal Event 3 Over Limit',
        eventType: 'BIRTHDAY',
        eventDate: new Date(Date.now() + 10 * 86400000).toISOString(),
        venue: 'Home'
      })
    });
    assert.strictEqual(pEv3.status, 403);
    assert.strictEqual((await pEv3.json()).code, 'LIMIT_CAMPAIGNS_REACHED');

    assert.strictEqual((await fetch(`${baseUrl}/reminders/upcoming`, { headers: pHeaders })).status, 403);
    assert.strictEqual((await fetch(`${baseUrl}/guests/export`, { headers: pHeaders })).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/workspace/invite`, {
      method: 'POST',
      headers: pHeaders,
      body: JSON.stringify({ email: memberAuth.user.email })
    })).status, 403);
    await assert.rejects(() => subscriptionService.enforceLimit(pAuth.user.id, 'SEND_AUTOMATED_WHATSAPP', { count: 1 }), { statusCode: 403 });
    await assert.rejects(() => subscriptionService.enforceLimit(pAuth.user.id, 'ADD_CONTACT', { count: 201 }), { code: 'LIMIT_CONTACTS_REACHED' });

    // FAMILY: Reminders allowed (Birthday/Anniversary/Festival), Custom reminder blocked; invite blocked; WA blocked; 500 contacts / 5 campaigns
    const fHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${fAuth.accessToken}` };
    assert.strictEqual((await fetch(`${baseUrl}/reminders/upcoming`, { headers: fHeaders })).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/reminders/upcoming?type=CUSTOM`, { headers: fHeaders })).status, 403);
    assert.strictEqual((await fetch(`${baseUrl}/workspace/invite`, {
      method: 'POST',
      headers: fHeaders,
      body: JSON.stringify({ email: memberAuth.user.email })
    })).status, 403);
    await assert.rejects(() => subscriptionService.enforceLimit(fAuth.user.id, 'SEND_AUTOMATED_WHATSAPP', { count: 1 }), { statusCode: 403 });
    await assert.rejects(() => subscriptionService.enforceLimit(fAuth.user.id, 'ADD_CONTACT', { count: 501 }), { code: 'LIMIT_CONTACTS_REACHED' });
    await assert.rejects(() => subscriptionService.enforceLimit(fAuth.user.id, 'IMPORT_CONTACTS', { count: 501 }), { code: 'LIMIT_CONTACTS_REACHED' });

    // FAMILY PLUS: 1000 contacts, 8 campaigns, 500 WA msgs, Custom reminders, 2 workspace members
    const fpHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${fpAuth.accessToken}` };
    const mHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${memberAuth.accessToken}` };

    assert.strictEqual((await fetch(`${baseUrl}/reminders/upcoming?type=CUSTOM`, { headers: fpHeaders })).status, 200);
    assert.strictEqual(await subscriptionService.enforceLimit(fpAuth.user.id, 'SEND_AUTOMATED_WHATSAPP', { count: 500 }), true);
    await assert.rejects(() => subscriptionService.enforceLimit(fpAuth.user.id, 'SEND_AUTOMATED_WHATSAPP', { count: 501 }), { code: 'LIMIT_WHATSAPP_REACHED' });

    // Invite 1 member (succeeds), 2nd invite blocked
    const inv1 = await fetch(`${baseUrl}/workspace/invite`, {
      method: 'POST',
      headers: fpHeaders,
      body: JSON.stringify({ email: memberAuth.user.email, name: 'Spouse' })
    });
    assert.strictEqual(inv1.status, 201);
    const inv1Body = await inv1.json();

    const inv2 = await fetch(`${baseUrl}/workspace/invite`, {
      method: 'POST',
      headers: fpHeaders,
      body: JSON.stringify({ email: 'third_person@example.com', name: 'Cousin' })
    });
    assert.strictEqual(inv2.status, 403);

    // Member accepts invite -> now member accesses shared Family Plus workspace!
    const accRes = await fetch(`${baseUrl}/workspace/invites/${inv1Body.invite.id}/accept`, {
      method: 'POST',
      headers: mHeaders
    });
    assert.strictEqual(accRes.status, 200);

    // Member can create guest in shared Family Plus workspace
    const memberGuestRes = await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers: mHeaders,
      body: JSON.stringify({ fullName: 'Shared Family Guest', whatsappNumber: '+919822211111' })
    });
    assert.strictEqual(memberGuestRes.status, 201);
  });

  // -------------------------------------------------------------------------
  // 6. Expired, Cancelled, Pending & Existing Free Users Lifecycle
  // -------------------------------------------------------------------------
  await t.test('6. Expired, Cancelled (past period), and Existing Free accounts retain read-only access and lose paid entitlements', async () => {
    const expAuth = await registerFreshUser('expired_user');
    const expHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${expAuth.accessToken}` };

    // Activate Family Plus via payment, create 1 guest & 1 event
    const oRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers: expHeaders,
      body: JSON.stringify({ planId: familyPlusPlan.id, billingCycle: 'MONTHLY' })
    });
    const o = await oRes.json();
    const pid = `pay_exp_${ts}`;
    const vRes = await fetch(`${baseUrl}/subscriptions/verify-payment`, {
      method: 'POST',
      headers: expHeaders,
      body: JSON.stringify({
        orderId: o.orderId,
        paymentId: pid,
        signature: razorpayProvider.generateSandboxSignature(o.orderId, pid)
      })
    });
    assert.strictEqual(vRes.status, 200);

    const gCreate = await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers: expHeaders,
      body: JSON.stringify({ fullName: 'Saved Before Expiry', whatsappNumber: '+919833311111' })
    });
    const gId = (await gCreate.json()).guest.id;

    // 6a. Cancelled within billing period: retains access until expiresAt
    const cancelRes = await fetch(`${baseUrl}/subscriptions/cancel`, { method: 'POST', headers: expHeaders });
    assert.strictEqual(cancelRes.status, 200);
    const getCurActiveCancel = await fetch(`${baseUrl}/subscriptions/current`, { headers: expHeaders });
    assert.strictEqual((await getCurActiveCancel.json()).isExpired, false);

    // 6b. Cancelled BEYOND billing period (expiresAt 1 hour ago): immediately blocked!
    await prisma.userSubscription.update({
      where: { userId: expAuth.user.id },
      data: { expiresAt: new Date(Date.now() - 3600 * 1000) }
    });
    assert.strictEqual((await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers: expHeaders,
      body: JSON.stringify({ fullName: 'Blocked After Cancel', whatsappNumber: '+919833322222' })
    })).status, 403);
    assert.strictEqual((await fetch(`${baseUrl}/guests/${gId}`, {
      method: 'PUT',
      headers: expHeaders,
      body: JSON.stringify({ fullName: 'Tamper Edit' })
    })).status, 403);

    // 6c. Status ACTIVE with expiresAt 2 days ago (previously bypassed via 7-day grace window!): MUST be immediately blocked!
    await prisma.userSubscription.update({
      where: { userId: expAuth.user.id },
      data: { status: 'ACTIVE', expiresAt: new Date(Date.now() - 2 * 86400000) }
    });
    const expCurRes = await fetch(`${baseUrl}/subscriptions/current`, { headers: expHeaders });
    const expCurBody = await expCurRes.json();
    assert.strictEqual(expCurBody.isExpired, true);
    assert.strictEqual(expCurBody.inGracePeriod, false);

    assert.strictEqual((await fetch(`${baseUrl}/events`, {
      method: 'POST',
      headers: expHeaders,
      body: JSON.stringify({
        name: 'Expired Grace Bypass',
        eventType: 'OTHER',
        eventDate: new Date(Date.now() + 5 * 86400000).toISOString(),
        venue: 'Hall'
      })
    })).status, 403);

    // Data remains readable in read-only mode + billing/plans remain accessible
    assert.strictEqual((await fetch(`${baseUrl}/guests`, { headers: expHeaders })).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/events`, { headers: expHeaders })).status, 200);
    assert.strictEqual((await fetch(`${baseUrl}/subscriptions/history`, { headers: expHeaders })).status, 200);

    // 6d. Existing historical Free user retains login & read access to existing data, blocked from writes/paid features
    if (freePlan) {
      const freeAuth = await registerFreshUser('legacy_free');
      await prisma.userSubscription.create({
        data: {
          userId: freeAuth.user.id,
          planId: freePlan.id,
          status: 'ACTIVE',
          startsAt: new Date(Date.now() - 30 * 86400000),
          expiresAt: new Date(Date.now() + 3650 * 86400000)
        }
      });
      await prisma.guest.create({
        data: { userId: freeAuth.user.id, fullName: 'Legacy Free Contact', whatsappNumber: '+919844411111' }
      });

      const freeHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${freeAuth.accessToken}` };
      const freeMe = await (await fetch(`${baseUrl}/auth/me`, { headers: freeHeaders })).json();
      assert.strictEqual(freeMe.user.hasActivePaidSubscription, false);

      const freeGuests = await fetch(`${baseUrl}/guests`, { headers: freeHeaders });
      assert.strictEqual(freeGuests.status, 200);
      assert.strictEqual((await freeGuests.json()).guests.length, 1);

      assert.strictEqual((await fetch(`${baseUrl}/subscriptions/current`, { headers: freeHeaders })).status, 200);
      assert.strictEqual((await fetch(`${baseUrl}/guests`, {
        method: 'POST',
        headers: freeHeaders,
        body: JSON.stringify({ fullName: 'New Blocked', whatsappNumber: '+919844422222' })
      })).status, 403);
      assert.strictEqual((await fetch(`${baseUrl}/invitations`, {
        method: 'POST',
        headers: freeHeaders,
        body: JSON.stringify({ eventId: 'any' })
      })).status, 403);
    }

    // 6e. Payment refund webhook revokes subscription immediately
    const refundPayload = JSON.stringify({
      event_id: `evt_audit_${ts}_refund`,
      event: 'payment.refunded',
      payload: {
        payment: {
          entity: {
            id: pid,
            order_id: o.orderId
          }
        }
      }
    });
    const refWhRes = await fetch(`${baseUrl}/subscriptions/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signWebhook(refundPayload) },
      body: refundPayload
    });
    assert.strictEqual(refWhRes.status, 200);
    const refundedSub = await prisma.userSubscription.findUnique({ where: { userId: expAuth.user.id } });
    assert.strictEqual(refundedSub.status, 'EXPIRED');
    const refundedTx = await prisma.paymentTransaction.findUnique({ where: { orderId: o.orderId } });
    assert.strictEqual(refundedTx.status, 'REFUNDED');
  });
});
