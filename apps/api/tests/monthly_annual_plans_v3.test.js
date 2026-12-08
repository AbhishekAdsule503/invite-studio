import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import authService from '../src/services/auth.service.js';
import subscriptionService from '../src/services/subscription.service.js';
import razorpayProvider from '../src/services/payments/razorpayProvider.js';
import paymentService from '../src/services/payments/payment.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../');

function signWebhook(rawBody) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || 'sandbox_razorpay_secret_test_key';
  return razorpayProvider.constructor.prototype
    ? import('crypto').then((c) => c.createHmac('sha256', secret).update(rawBody).digest('hex'))
    : '';
}

test('Final Monthly & Annual Subscription System + Uniform 500 Guests Per Event', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const ts = Date.now();
  const createdUserIds = [];

  const [personalPlan, familyPlan, familyPlusPlan, freePlan] = await Promise.all([
    prisma.subscriptionPlan.findUnique({ where: { code: 'PERSONAL' } }),
    prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY' } }),
    prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY_PLUS' } }),
    prisma.subscriptionPlan.findUnique({ where: { code: 'FREE' } })
  ]);

  assert.ok(personalPlan && familyPlan && familyPlusPlan, 'All 3 core paid plans must exist');

  async function createPaidHost(prefix, plan, billingCycle) {
    const email = `${prefix}_${ts}_${Math.random().toString(36).slice(2, 6)}@example.com`;
    const session = await authService.createTestSession(email, {
      name: `${prefix} Host`,
      contactConsentGranted: true
    });
    const userId = session.user.id;
    createdUserIds.push(userId);

    const now = new Date();
    const days = billingCycle === 'YEARLY' ? 365 : 30;
    await prisma.userSubscription.upsert({
      where: { userId },
      create: {
        userId,
        planId: plan.id,
        status: 'ACTIVE',
        billingCycle,
        startsAt: now,
        expiresAt: new Date(now.getTime() + days * 86400000),
        currentPeriodStartsAt: now,
        currentPeriodEndsAt: new Date(now.getTime() + 30 * 86400000)
      },
      update: {
        planId: plan.id,
        status: 'ACTIVE',
        billingCycle,
        startsAt: now,
        expiresAt: new Date(now.getTime() + days * 86400000),
        currentPeriodStartsAt: now,
        currentPeriodEndsAt: new Date(now.getTime() + 30 * 86400000)
      }
    });

    return { userId, token: session.accessToken, email };
  }

  t.after(async () => {
    try {
      if (createdUserIds.length > 0) {
        await prisma.consentAuditEvent.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.userConsent.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.invitation.deleteMany({ where: { event: { userId: { in: createdUserIds } } } });
        await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: createdUserIds } } } });
        await prisma.event.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.guest.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.paymentTransaction.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.subscriptionHistory.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.userSubscription.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await prisma.$disconnect();
    }
  });

  // A. Verify all 6 plan-interval entitlements & public catalog
  await t.test('A. Catalog & backend resolution match exact Monthly and Annual entitlements for all 3 paid plans', async () => {
    const res = await fetch(`${baseUrl}/subscriptions/plans`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.plans.length, 3, 'Only 3 paid plans exposed');
    assert.ok(!body.plans.some((p) => ['FREE', 'TRIAL'].includes(p.code)), 'Free/Trial never exposed');

    const pPersonal = body.plans.find((p) => p.code === 'PERSONAL');
    const pFamily = body.plans.find((p) => p.code === 'FAMILY');
    const pFamilyPlus = body.plans.find((p) => p.code === 'FAMILY_PLUS');

    assert.strictEqual(pPersonal.priceMonthly, 9900);
    assert.strictEqual(pPersonal.priceYearly, 99900);
    assert.strictEqual(pPersonal.maxContacts, 200);
    assert.strictEqual(pPersonal.maxContactsYearly, 750);
    assert.strictEqual(pPersonal.maxCampaignsPerMonth, 2);
    assert.strictEqual(pPersonal.maxCampaignsPerMonthYearly, 4);
    assert.strictEqual(pPersonal.maxGuestsPerEvent, 500);
    assert.strictEqual(pPersonal.maxAutomatedWhatsApp, 0);

    assert.strictEqual(pFamily.priceMonthly, 19900);
    assert.strictEqual(pFamily.priceYearly, 199900);
    assert.strictEqual(pFamily.maxContacts, 500);
    assert.strictEqual(pFamily.maxContactsYearly, 1500);
    assert.strictEqual(pFamily.maxCampaignsPerMonth, 5);
    assert.strictEqual(pFamily.maxCampaignsPerMonthYearly, 10);
    assert.strictEqual(pFamily.maxGuestsPerEvent, 500);
    assert.strictEqual(pFamily.maxAutomatedWhatsApp, 0);
    assert.strictEqual(pFamily.maxWorkspaceMembers, 1);

    assert.strictEqual(pFamilyPlus.priceMonthly, 39900);
    assert.strictEqual(pFamilyPlus.priceYearly, 399900);
    assert.strictEqual(pFamilyPlus.maxContacts, 1000);
    assert.strictEqual(pFamilyPlus.maxContactsYearly, 3000);
    assert.strictEqual(pFamilyPlus.maxCampaignsPerMonth, 8);
    assert.strictEqual(pFamilyPlus.maxCampaignsPerMonthYearly, 16);
    assert.strictEqual(pFamilyPlus.maxGuestsPerEvent, 500);
    assert.strictEqual(pFamilyPlus.maxAutomatedWhatsApp, 500);
    assert.strictEqual(pFamilyPlus.maxWorkspaceMembers, 2);

    // Check resolved entitlements via /subscriptions/current for Annual hosts
    const pAnnual = await createPaidHost('ent_pa', personalPlan, 'YEARLY');
    const paSub = await (await fetch(`${baseUrl}/subscriptions/current`, { headers: { Authorization: `Bearer ${pAnnual.token}` } })).json();
    assert.strictEqual(paSub.billingCycle, 'YEARLY');
    assert.strictEqual(paSub.usage.contacts.limit, 750);
    assert.strictEqual(paSub.usage.campaigns.limit, 4);
    assert.strictEqual(paSub.usage.maxGuestsPerEvent, 500);

    const fAnnual = await createPaidHost('ent_fa', familyPlan, 'YEARLY');
    const faSub = await (await fetch(`${baseUrl}/subscriptions/current`, { headers: { Authorization: `Bearer ${fAnnual.token}` } })).json();
    assert.strictEqual(faSub.usage.contacts.limit, 1500);
    assert.strictEqual(faSub.usage.campaigns.limit, 10);
    assert.strictEqual(faSub.usage.maxGuestsPerEvent, 500);

    const fpAnnual = await createPaidHost('ent_fpa', familyPlusPlan, 'YEARLY');
    const fpaSub = await (await fetch(`${baseUrl}/subscriptions/current`, { headers: { Authorization: `Bearer ${fpAnnual.token}` } })).json();
    assert.strictEqual(fpaSub.usage.contacts.limit, 3000);
    assert.strictEqual(fpaSub.usage.campaigns.limit, 16);
    assert.strictEqual(fpaSub.usage.maxGuestsPerEvent, 500);
    assert.strictEqual(fpaSub.usage.automatedWhatsApp.limit, 500);
  });

  // B & C. Uniform 500-guest cap, 501st rejected, 500-guest campaign = 1 campaign + concurrency lock
  await t.test('B-C. Personal, Family & Family Plus each allow 500 event guests, reject #501, and count 500-guest campaign as 1', async () => {
    for (const [label, planObj, cycle] of [
      ['personal_mo', personalPlan, 'MONTHLY'],
      ['family_mo', familyPlan, 'MONTHLY'],
      ['fplus_mo', familyPlusPlan, 'MONTHLY']
    ]) {
      const host = await createPaidHost(`evt500_${label}`, planObj, cycle);

      // Create 1 event via API
      const evRes = await fetch(`${baseUrl}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({
          name: `${label} Grand Gala`,
          eventType: 'WEDDING',
          eventDate: new Date(Date.now() + 14 * 86400000).toISOString(),
          venue: 'Royal Hall'
        })
      });
      assert.strictEqual(evRes.status, 201);
      const eventId = (await evRes.json()).event.id;

      // Seed 499 event guests quickly, then add the 500th via real HTTP endpoint
      const bulkRows = Array.from({ length: 499 }, (_, i) => ({
        eventId,
        name: `Guest ${i + 1}`,
        whatsappNumber: `+919900${String(100000 + i)}`
      }));
      await prisma.eventGuest.createMany({ data: bulkRows });

      // Add 500th guest via HTTP POST /events/:id/guests/new (saveToMyGuests: false so Personal's 200 saved contact limit isn't touched)
      const g500Res = await fetch(`${baseUrl}/events/${eventId}/guests/new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({
          name: 'Guest 500',
          whatsappNumber: '+919900999500',
          saveToMyGuests: false
        })
      });
      assert.strictEqual(g500Res.status, 201, `${label} must allow 500th guest per event`);

      // Attempting 501st guest MUST fail with 403 LIMIT_EVENT_GUESTS_REACHED
      const g501Res = await fetch(`${baseUrl}/events/${eventId}/guests/new`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
        body: JSON.stringify({
          name: 'Guest 501',
          whatsappNumber: '+919900999501',
          saveToMyGuests: false
        })
      });
      assert.strictEqual(g501Res.status, 403);
      const g501Body = await g501Res.json();
      assert.strictEqual(g501Body.code, 'LIMIT_EVENT_GUESTS_REACHED');

      // Generate invitations for all 500 guests in ONE campaign (Personal shares with all 500!)
      if (label === 'personal_mo') {
        const invRes = await fetch(`${baseUrl}/invitations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${host.token}` },
          body: JSON.stringify({ eventId, customMessage: 'Welcome!' })
        });
        assert.strictEqual(invRes.status, 201);
        const invBody = await invRes.json();
        assert.strictEqual(invBody.generatedCount, 500);

        const listInv = await (await fetch(`${baseUrl}/invitations?eventId=${eventId}&limit=500`, {
          headers: { Authorization: `Bearer ${host.token}` }
        })).json();
        assert.strictEqual(listInv.invitations.length, 500);

        // Mark one sent individually — campaign usage MUST stay at 1 (NOT 500 or 2)
        const firstInvId = listInv.invitations[0].id;
        await fetch(`${baseUrl}/invitations/${firstInvId}/mark-sent`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${host.token}` }
        });

        const subAfter = await subscriptionService.getCurrentSubscription(host.userId);
        assert.strictEqual(subAfter.usage.campaigns.used, 1, 'One 500-guest campaign must count as ONLY 1 campaign');
        assert.strictEqual(subAfter.usage.campaigns.limit, 2);
      }
    }

    // Concurrent campaign quota lock test (Personal Monthly has max 2 campaigns/mo)
    const raceHost = await createPaidHost('race_mo', personalPlan, 'MONTHLY');
    const raceResults = await Promise.all(
      [1, 2, 3, 4].map((idx) =>
        fetch(`${baseUrl}/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${raceHost.token}` },
          body: JSON.stringify({
            name: `Concurrent Event ${idx}`,
            eventType: 'BIRTHDAY',
            eventDate: new Date(Date.now() + 10 * 86400000).toISOString(),
            venue: 'Venue'
          })
        }).then((r) => r.status)
      )
    );
    const createdCount = raceResults.filter((s) => s === 201).length;
    const blockedCount = raceResults.filter((s) => s === 403).length;
    assert.strictEqual(createdCount, 2, 'Concurrent creation must allow strictly 2 events on Personal Monthly');
    assert.strictEqual(blockedCount, 2, 'Excess concurrent requests must be rejected cleanly with 403');

    // Annual monthly reset verification (Personal Annual gets 4/month, resets every 30-day window)
    const annualResetHost = await createPaidHost('ann_reset', personalPlan, 'YEARLY');
    const pastWindowStart = new Date(Date.now() - 45 * 86400000);
    await prisma.userSubscription.update({
      where: { userId: annualResetHost.userId },
      data: {
        startsAt: pastWindowStart,
        currentPeriodStartsAt: pastWindowStart,
        currentPeriodEndsAt: new Date(pastWindowStart.getTime() + 30 * 86400000)
      }
    });
    // Backdate 4 old events into month 1
    for (let i = 0; i < 4; i++) {
      await prisma.event.create({
        data: {
          userId: annualResetHost.userId,
          name: `Month 1 Event ${i}`,
          eventType: 'OTHER',
          eventDate: new Date(Date.now() + 20 * 86400000),
          venue: 'Hall',
          createdAt: new Date(pastWindowStart.getTime() + 86400000)
        }
      });
    }
    // Current month (month 2) must now have 0 / 4 used!
    const month2Sub = await subscriptionService.getCurrentSubscription(annualResetHost.userId);
    assert.strictEqual(month2Sub.usage.campaigns.limit, 4);
    assert.strictEqual(month2Sub.usage.campaigns.used, 0, 'Annual subscription must reset campaign quota monthly');
  });

  // D. Billing Monthly vs Annual Razorpay purchase, signature validation, webhook & preservation
  await t.test('D. Monthly (₹99) & Annual (₹999) Razorpay billing, webhook idempotency & cancellation', async () => {
    const email = `bill_${ts}@example.com`;
    const session = await authService.createTestSession(email, { name: 'Billing Host', contactConsentGranted: true });
    const userId = session.user.id;
    createdUserIds.push(userId);
    await prisma.userSubscription.deleteMany({ where: { userId } });

    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` };

    // 1. Purchase Personal Monthly (₹99)
    const moOrderRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId: personalPlan.id, billingCycle: 'MONTHLY' })
    });
    const moOrder = await moOrderRes.json();
    assert.strictEqual(moOrderRes.status, 200, `Expected Monthly create-order 200, got ${moOrderRes.status}: ${JSON.stringify(moOrder)}`);
    assert.strictEqual(moOrder.amount, 9900);
    assert.strictEqual(moOrder.billingCycle, 'MONTHLY');

    // Reject forged signature
    const badVerify = await fetch(`${baseUrl}/subscriptions/verify-payment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ orderId: moOrder.orderId, paymentId: `pay_bad_${ts}`, signature: 'forged_sig' })
    });
    assert.strictEqual(badVerify.status, 400);

    // Purchase Annual (₹999) and verify
    const yrOrderRes = await fetch(`${baseUrl}/subscriptions/create-order`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ planId: personalPlan.id, billingCycle: 'YEARLY' })
    });
    const yrOrder = await yrOrderRes.json();
    assert.strictEqual(yrOrderRes.status, 200, `Expected Yearly create-order 200, got ${yrOrderRes.status}: ${JSON.stringify(yrOrder)}`);
    assert.strictEqual(yrOrder.amount, 99900);
    assert.strictEqual(yrOrder.billingCycle, 'YEARLY');

    const payId = `pay_yr_${ts}`;
    const sig = razorpayProvider.generateSandboxSignature(yrOrder.orderId, payId);
    const okVerify = await fetch(`${baseUrl}/subscriptions/verify-payment`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ orderId: yrOrder.orderId, paymentId: payId, signature: sig })
    });
    assert.strictEqual(okVerify.status, 200);
    const verifiedSub = await subscriptionService.getCurrentSubscription(userId);
    assert.strictEqual(verifiedSub.billingCycle, 'YEARLY');
    assert.strictEqual(verifiedSub.usage.contacts.limit, 750);
    assert.strictEqual(verifiedSub.usage.campaigns.limit, 4);
    assert.strictEqual(verifiedSub.usage.maxGuestsPerEvent, 500);

    // Webhook idempotency
    const rawWebhook = JSON.stringify({
      event_id: `evt_v3_${ts}`,
      event: 'order.paid',
      payload: {
        payment: { entity: { id: payId, order_id: yrOrder.orderId, amount: 99900, currency: 'INR', status: 'captured' } }
      }
    });
    const whRes = await paymentService.processWebhook(
      Buffer.from(rawWebhook),
      await signWebhook(rawWebhook)
    );
    assert.strictEqual(whRes.alreadyProcessed, true);
  });

  // E. Frontend verification for UI copy & limits
  await t.test('E. Frontend pricing, dashboard, admin, and event guest limits reflect uniform 500 guests and Save ~16%', async () => {
    const plansUi = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/(dashboard)/subscription/plans/page.tsx'), 'utf8');
    const subUi = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/(dashboard)/subscription/page.tsx'), 'utf8');
    const adminUi = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/admin/plans/page.tsx'), 'utf8');
    const genModal = fs.readFileSync(path.join(repoRoot, 'apps/web/src/components/invitations/GenerateInvitationsModal.tsx'), 'utf8');

    assert.ok(plansUi.includes('Save ~16%'), 'Annual discount badge updated to ~16%');
    assert.ok(plansUi.includes('500 guests'), '500 guests/event shown clearly');
    assert.ok(!adminUi.includes('Basic, Standard, Premium'), 'Old plan names removed from Admin Plans UI');
    assert.ok(!adminUi.includes('250 Guests per Event'), 'Old 250 guest placeholder removed from Admin Plans UI');
    assert.ok(subUi.includes('Guests per Event'), 'Dashboard shows uniform Guests per Event limit');
    assert.ok(genModal.includes('limit: 500'), 'GenerateInvitationsModal loads up to 500 guests');
    assert.ok(freePlan === null || freePlan.isActive === false, 'Free plan stays archived');
  });
});
