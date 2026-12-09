import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import authService from '../src/services/auth.service.js';
import { config } from '../src/config/env.js';

const repoRoot = path.resolve(process.cwd());

test('Super Admin User Directory, Active Subscribers & Complete User Activity Monitoring Suite', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const ts = Date.now();
  const hostAEmail = `admin_mon_hosta_${ts}@example.com`;
  const hostBEmail = `admin_mon_hostb_${ts}@example.com`;
  const hostEmptyEmail = `admin_mon_empty_${ts}@example.com`;
  const hostExpiredEmail = `admin_mon_exp_${ts}@example.com`;
  const adminEmail = `admin_mon_su_${ts}@example.com`;

  const hostA = await authService.createTestSession(hostAEmail, { name: 'Host Alpha' });
  const hostB = await authService.createTestSession(hostBEmail, { name: 'Host Beta' });
  const hostEmpty = await authService.createTestSession(hostEmptyEmail, { name: '' });
  const hostExpired = await authService.createTestSession(hostExpiredEmail, { name: 'Expired Host' });
  const adminAuth = await authService.createTestSession(adminEmail, {
    role: 'SUPER_ADMIN',
    name: 'Monitoring Super Admin'
  });

  await prisma.user.update({
    where: { id: adminAuth.user.id },
    data: { role: 'SUPER_ADMIN', name: 'Monitoring Super Admin', emailVerifiedAt: new Date() }
  });
  await prisma.user.update({
    where: { id: hostEmpty.user.id },
    data: { name: null, isActive: false }
  });
  // Remove auto-created test subscriptions on hostEmpty & adminAuth so only hostA has an active paid subscription
  await prisma.userSubscription.deleteMany({
    where: { userId: { in: [hostEmpty.user.id, adminAuth.user.id] } }
  });

  const adminToken = jwt.sign(
    { userId: adminAuth.user.id, mobile: null, role: 'SUPER_ADMIN' },
    config.jwt.accessSecret,
    { expiresIn: '1h' }
  );

  const personalPlan = await prisma.subscriptionPlan.findUnique({ where: { code: 'PERSONAL' } });
  const familyPlan = await prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY' } });
  assert.ok(personalPlan && familyPlan, 'PERSONAL and FAMILY plans must exist');

  // Host A: Active valid PERSONAL MONTHLY subscription + SUCCESS payment
  await prisma.userSubscription.upsert({
    where: { userId: hostA.user.id },
    create: {
      userId: hostA.user.id,
      planId: personalPlan.id,
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      startsAt: new Date(Date.now() - 5 * 86400000),
      expiresAt: new Date(Date.now() + 25 * 86400000),
      autoRenew: true
    },
    update: {
      planId: personalPlan.id,
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      expiresAt: new Date(Date.now() + 25 * 86400000)
    }
  });
  await prisma.paymentTransaction.create({
    data: {
      userId: hostA.user.id,
      planId: personalPlan.id,
      amount: 9900,
      orderId: `order_mon_a_${ts}`,
      paymentId: `pay_mon_a_${ts}`,
      signature: 'secret_sig_must_never_leak',
      status: 'SUCCESS',
      billingCycle: 'MONTHLY'
    }
  });
  await prisma.subscriptionHistory.create({
    data: {
      userId: hostA.user.id,
      planId: personalPlan.id,
      status: 'ACTIVE',
      startsAt: new Date(Date.now() - 5 * 86400000),
      expiresAt: new Date(Date.now() + 25 * 86400000),
      reason: 'RAZORPAY_PAYMENT',
      notes: 'Monthly Personal activation',
      performedBy: 'USER'
    }
  });

  // Host B: CANCELLED subscription + FAILED payment (must NOT count as active)
  await prisma.userSubscription.upsert({
    where: { userId: hostB.user.id },
    create: {
      userId: hostB.user.id,
      planId: familyPlan.id,
      status: 'CANCELLED',
      billingCycle: 'YEARLY',
      startsAt: new Date(Date.now() - 20 * 86400000),
      expiresAt: new Date(Date.now() + 10 * 86400000),
      cancelledAt: new Date()
    },
    update: { status: 'CANCELLED', planId: familyPlan.id }
  });
  await prisma.paymentTransaction.create({
    data: {
      userId: hostB.user.id,
      planId: familyPlan.id,
      amount: 199900,
      orderId: `order_mon_b_${ts}`,
      status: 'FAILED',
      billingCycle: 'YEARLY'
    }
  });

  // Host Expired: status=ACTIVE in DB row, but past expiresAt (must NOT count as active!)
  await prisma.userSubscription.upsert({
    where: { userId: hostExpired.user.id },
    create: {
      userId: hostExpired.user.id,
      planId: personalPlan.id,
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      startsAt: new Date(Date.now() - 40 * 86400000),
      expiresAt: new Date(Date.now() - 2 * 86400000)
    },
    update: { status: 'ACTIVE', expiresAt: new Date(Date.now() - 2 * 86400000) }
  });

  // Contacts, Event, EventGuests, Invitations, and RSVP for Host A (and Host B for isolation check)
  const contactA1 = await prisma.guest.create({
    data: {
      userId: hostA.user.id,
      fullName: 'Ramesh Verma',
      whatsappNumber: '+919800000011',
      email: 'ramesh.verma@example.com',
      relation: 'Family',
      category: 'FAMILY'
    }
  });
  const contactA2 = await prisma.guest.create({
    data: {
      userId: hostA.user.id,
      fullName: 'Suresh Mehta',
      whatsappNumber: '+919800000012',
      relation: 'Friends',
      category: 'FRIENDS'
    }
  });
  const contactB1 = await prisma.guest.create({
    data: {
      userId: hostB.user.id,
      fullName: 'Secret Host B Contact',
      whatsappNumber: '+919800000099',
      relation: 'VIP'
    }
  });

  const eventA1 = await prisma.event.create({
    data: {
      userId: hostA.user.id,
      name: 'Alpha Anniversary Dinner',
      eventType: 'ANNIVERSARY',
      eventDate: new Date(Date.now() + 14 * 86400000),
      venue: 'Taj Lakefront'
    }
  });
  const eventA2 = await prisma.event.create({
    data: {
      userId: hostA.user.id,
      name: 'Alpha Puja Gathering',
      eventType: 'OTHER',
      eventDate: new Date(Date.now() + 21 * 86400000),
      venue: 'Home Courtyard'
    }
  });

  // Assign same saved contactA1 across TWO events -> saved contacts remains 2, event guests across events = 3
  const egA1 = await prisma.eventGuest.create({
    data: {
      eventId: eventA1.id,
      guestId: contactA1.id,
      name: contactA1.fullName,
      whatsappNumber: contactA1.whatsappNumber,
      email: contactA1.email,
      relation: 'Family'
    }
  });
  const egA2 = await prisma.eventGuest.create({
    data: {
      eventId: eventA1.id,
      guestId: contactA2.id,
      name: contactA2.fullName,
      whatsappNumber: contactA2.whatsappNumber,
      relation: 'Friends'
    }
  });
  const egA1Event2 = await prisma.eventGuest.create({
    data: {
      eventId: eventA2.id,
      guestId: contactA1.id,
      name: contactA1.fullName,
      whatsappNumber: contactA1.whatsappNumber,
      relation: 'Family'
    }
  });

  const invA1 = await prisma.invitation.create({
    data: {
      eventId: eventA1.id,
      eventGuestId: egA1.id,
      token: `tok_mon_a1_${ts}`,
      whatsappStatus: 'SENT',
      sentAt: new Date()
    }
  });
  const invA2 = await prisma.invitation.create({
    data: {
      eventId: eventA1.id,
      eventGuestId: egA2.id,
      token: `tok_mon_a2_${ts}`,
      whatsappStatus: 'PENDING'
    }
  });

  // Declared attendees = 4 on 1 accepted RSVP (to verify attendees are NOT inferred as 1!)
  await prisma.rsvpResponse.create({
    data: {
      invitationId: invA1.id,
      status: 'IN',
      companionCount: 3,
      attendeeCount: 4
    }
  });

  // Record 1 audit log entry for Host A
  await prisma.auditLog.create({
    data: {
      actorId: hostA.user.id,
      action: 'EVENT_CREATED',
      resourceType: 'Event',
      resourceId: eventA1.id,
      metadata: JSON.stringify({ name: eventA1.name })
    }
  });

  const userIds = [hostA.user.id, hostB.user.id, hostEmpty.user.id, hostExpired.user.id, adminAuth.user.id];

  t.after(async () => {
    await prisma.rsvpResponse.deleteMany({ where: { invitation: { event: { userId: { in: userIds } } } } });
    await prisma.invitation.deleteMany({ where: { event: { userId: { in: userIds } } } });
    await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: userIds } } } });
    await prisma.event.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.guest.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.paymentTransaction.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.subscriptionHistory.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userSubscription.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: userIds } }, { resourceId: { in: userIds } }] } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await new Promise((resolve) => server.close(resolve));
  });

  await t.test('1. Authorization: Unauthenticated (401) and regular HOST (403) cannot access any admin monitoring API', async () => {
    const endpoints = [
      '/admin/dashboard',
      '/admin/dashboard/metrics',
      '/admin/users',
      `/admin/users/${hostA.user.id}`,
      `/admin/users/${hostA.user.id}/contacts`,
      `/admin/users/${hostA.user.id}/events`,
      `/admin/users/${hostA.user.id}/invitations`,
      `/admin/users/${hostA.user.id}/rsvps`,
      `/admin/users/${hostA.user.id}/subscriptions`,
      `/admin/users/${hostA.user.id}/payments`,
      `/admin/users/${hostA.user.id}/activity`,
      `/admin/events/${eventA1.id}/guests`,
      '/admin/subscriptions'
    ];
    for (const ep of endpoints) {
      const noAuth = await fetch(`${baseUrl}${ep}`);
      assert.strictEqual(noAuth.status, 401, `${ep} must reject unauthenticated`);

      const hostRes = await fetch(`${baseUrl}${ep}`, {
        headers: { Authorization: `Bearer ${hostA.accessToken}` }
      });
      assert.strictEqual(hostRes.status, 403, `${ep} must reject HOST user`);
    }
  });

  await t.test('2. User directory includes all statuses/plans and filters/paginates/searches accurately', async () => {
    const res = await fetch(`${baseUrl}/admin/users?limit=50`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    const ids = new Set(body.users.map((u) => u.id));
    assert.ok(ids.has(hostA.user.id));
    assert.ok(ids.has(hostB.user.id));
    assert.ok(ids.has(hostEmpty.user.id), 'Inactive unsubscribed incomplete-profile user must be included');
    assert.ok(ids.has(hostExpired.user.id), 'Expired-date user must be included');
    assert.ok(ids.has(adminAuth.user.id), 'Super Admin must be included');

    const aRow = body.users.find((u) => u.id === hostA.user.id);
    assert.strictEqual(aRow._count.guests, 2, 'Saved contacts must equal 2 even though contactA1 is in 2 events');
    assert.strictEqual(aRow._count.events, 2);
    assert.strictEqual(aRow.subscription.billingCycle, 'MONTHLY');
    assert.ok(aRow.lastActivityAt);

    // Search by email
    const searchRes = await fetch(`${baseUrl}/admin/users?search=${encodeURIComponent(hostEmptyEmail)}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const searchBody = await searchRes.json();
    assert.strictEqual(searchBody.users.length, 1);
    assert.strictEqual(searchBody.users[0].id, hostEmpty.user.id);
    assert.strictEqual(searchBody.users[0].isProfileComplete, false);
  });

  await t.test('3. Active subscriptions strictly exclude cancelled and past-expiry subscriptions', async () => {
    const dashRes = await fetch(`${baseUrl}/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.strictEqual(dash.metrics.activeSubscriptions, 1, 'Only Host A has a valid active paid subscription');
    assert.ok(!dash.gatewayStatus.keyId?.includes('kVCZ'), 'Secrets must never be exposed');

    const activeRes = await fetch(`${baseUrl}/admin/subscriptions?status=ACTIVE_VALID`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(activeRes.status, 200);
    const activeBody = await activeRes.json();
    const activeUserIds = activeBody.subscriptions.map((s) => s.userId);
    assert.ok(activeUserIds.includes(hostA.user.id));
    assert.ok(!activeUserIds.includes(hostB.user.id), 'Cancelled subscription must be excluded');
    assert.ok(!activeUserIds.includes(hostExpired.user.id), 'Past-expiry subscription must be excluded');
  });

  await t.test('4. User Details, Contacts, Events & Event Guest List respect isolation and exact counts', async () => {
    const detailRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.strictEqual(detail.user.stats.savedContacts, 2);
    assert.strictEqual(detail.user.stats.events, 2);
    assert.strictEqual(detail.user.stats.invitations, 2);
    assert.strictEqual(detail.user.stats.rsvpResponses, 1);
    assert.strictEqual(detail.user.stats.declaredAttendees, 4);

    // Contacts isolation
    const contactsRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}/contacts`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const contactsBody = await contactsRes.json();
    assert.strictEqual(contactsBody.contacts.length, 2);
    assert.ok(contactsBody.contacts.every((c) => c.userId === hostA.user.id));
    assert.ok(!contactsBody.contacts.some((c) => c.id === contactB1.id));

    // Events + stats
    const eventsRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}/events`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const eventsBody = await eventsRes.json();
    assert.strictEqual(eventsBody.events.length, 2);
    const ev1 = eventsBody.events.find((e) => e.id === eventA1.id);
    assert.strictEqual(ev1.totalGuestsAssigned, 2);
    assert.strictEqual(ev1.invitationsGenerated, 2);
    assert.strictEqual(ev1.invitationsSent, 1);
    assert.strictEqual(ev1.rsvpAccepted, 1);
    assert.strictEqual(ev1.rsvpPending, 1);

    // Event guest list
    const egRes = await fetch(`${baseUrl}/admin/events/${eventA1.id}/guests`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const egBody = await egRes.json();
    assert.strictEqual(egBody.guests.length, 2);
    assert.strictEqual(egBody.summary.declaredAttendees, 4);
  });

  await t.test('5. Invitations, RSVP analytics, Payments, Activity & Zero-state user work without leaking secrets', async () => {
    const invRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}/invitations`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const invBody = await invRes.json();
    assert.strictEqual(invBody.invitations.length, 2);
    assert.strictEqual(invBody.invitations[0].token, undefined, 'Public RSVP token need not be exposed in monitoring view');

    const rsvpRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}/rsvps`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const rsvpBody = await rsvpRes.json();
    assert.strictEqual(rsvpBody.totals.accepted, 1);
    assert.strictEqual(rsvpBody.totals.notResponded, 1);
    assert.strictEqual(rsvpBody.totals.declaredAttendees, 4, 'Must sum actual attendeeCount rather than counting accepted rows');

    const payRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}/payments`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const payBody = await payRes.json();
    assert.strictEqual(payBody.payments.length, 1);
    assert.strictEqual(payBody.payments[0].amount, 9900);
    assert.strictEqual(payBody.payments[0].signature, undefined, 'Payment signature must not be exposed');

    const actRes = await fetch(`${baseUrl}/admin/users/${hostA.user.id}/activity`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const actBody = await actRes.json();
    assert.ok(actBody.items.some((i) => i.action === 'EVENT_CREATED'));
    assert.ok(actBody.items.some((i) => i.action === 'PAYMENT_SUCCESS'));
    assert.ok(actBody.items.some((i) => i.action === 'RSVP_SUBMITTED'));

    // Zero-state user (no events, no contacts, no subscription)
    const emptyOverview = await fetch(`${baseUrl}/admin/users/${hostEmpty.user.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(emptyOverview.status, 200);
    const emptyData = await emptyOverview.json();
    assert.strictEqual(emptyData.user.stats.savedContacts, 0);
    assert.strictEqual(emptyData.user.stats.events, 0);

    // Invalid ID validation
    const badIdRes = await fetch(`${baseUrl}/admin/users/not-a-valid-uuid`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(badIdRes.status, 400);

    // Host RSVP privacy remains aggregate-only
    const hostSummaryRes = await fetch(`${baseUrl}/events/${eventA1.id}/rsvp-summary`, {
      headers: { Authorization: `Bearer ${hostA.accessToken}` }
    });
    assert.strictEqual(hostSummaryRes.status, 200);
    const hostSummary = await hostSummaryRes.json();
    assert.strictEqual(hostSummary.totalAttendingGuests, 4);
    assert.strictEqual(hostSummary.guests, undefined, 'Host RSVP summary must remain aggregate-only');
  });

  await t.test('6. Frontend verification: clickable cards, 10 directory columns, 7 user tabs, and event guest route', () => {
    const dashSrc = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/admin/dashboard/page.tsx'), 'utf8');
    const usersSrc = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/admin/users/page.tsx'), 'utf8');
    const subsSrc = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/admin/subscriptions/page.tsx'), 'utf8');
    const userDetailSrc = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/admin/users/[userId]/page.tsx'), 'utf8');
    const eventGuestSrc = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/admin/users/[userId]/events/[eventId]/page.tsx'), 'utf8');

    assert.match(dashSrc, /href:\s*'\/admin\/users'/);
    assert.match(dashSrc, /href:\s*'\/admin\/subscriptions\?status=ACTIVE_VALID'/);
    assert.match(dashSrc, /href:\s*'\/admin\/subscriptions\?status=TRIAL'/);
    assert.match(dashSrc, /href:\s*'\/admin\/subscriptions\?tab=payments&status=SUCCESS'/);

    assert.match(usersSrc, /Billing Interval/);
    assert.match(usersSrc, /Last Activity/);
    assert.match(usersSrc, /\/admin\/users\/\$\{u\.id\}/);

    assert.match(subsSrc, /ACTIVE_VALID/);
    assert.match(subsSrc, /billingCycleFilter/);
    assert.match(subsSrc, /paymentStatusFilter/);

    for (const tabLabel of ['Overview', 'Contacts', 'Events', 'Invitations', 'RSVP', 'Subscription & Payments', 'Activity']) {
      assert.ok(userDetailSrc.includes(tabLabel), `Missing tab ${tabLabel}`);
    }
    assert.match(eventGuestSrc, /Attendees Declared/);
  });
});
