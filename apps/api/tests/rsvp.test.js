import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import authService from '../src/services/auth.service.js';
import eventService from '../src/services/event.service.js';
import invitationService from '../src/services/invitation.service.js';

test('RSVP Tracking & Privacy-First Dashboard Integration Test Suite', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  t.after(() => server.close());
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const mobileA = '+919888111001';
  const mobileB = '+919888111002';

  // Cleanup test users before running
  await prisma.otpChallenge.deleteMany({ where: { mobile: { in: [mobileA, mobileB] } } });
  await prisma.user.deleteMany({ where: { mobile: { in: [mobileA, mobileB] } } });

  // Prepare authenticated sessions for User A and User B via test session helper
  const authA = await authService.createTestSession(`rsvp_test_a_${Date.now()}@example.com`, { name: 'User A' });
  const tokenA = authA.accessToken;
  const userAId = authA.user.id;

  const authB = await authService.createTestSession(`rsvp_test_b_${Date.now()}@example.com`, { name: 'User B' });
  const tokenB = authB.accessToken;
  const userBId = authB.user.id;

  // Setup isolated test subscription plan with sufficient quota for test suite
  let testPlan = await prisma.subscriptionPlan.findFirst({
    where: { code: { in: ['FAMILY_PLUS', 'FAMILY', 'PREMIUM', 'STANDARD'] }, isActive: true }
  });
  if (!testPlan) {
    testPlan = await prisma.subscriptionPlan.findFirst({
      where: { maxCampaignsPerMonth: { gte: 20 } }
    });
  }
  if (!testPlan) {
    testPlan = await prisma.subscriptionPlan.upsert({
      where: { code: 'TEST_RSVP_UNLIMITED' },
      update: {
        maxEvents: 100,
        maxGuestsPerEvent: 1000,
        maxPermanentGuests: 1000,
        maxCampaignsPerMonth: 100,
        tier: 3
      },
      create: {
        code: 'TEST_RSVP_UNLIMITED',
        name: 'Test RSVP Plan',
        priceMonthly: 0,
        priceYearly: 0,
        currency: 'INR',
        maxEvents: 100,
        maxGuestsPerEvent: 1000,
        maxPermanentGuests: 1000,
        maxCampaignsPerMonth: 100,
        tier: 3,
        isActive: true
      }
    });
  }

  // Grant plan to both User A and User B
  await prisma.userSubscription.upsert({
    where: { userId: userAId },
    update: { planId: testPlan.id, status: 'ACTIVE' },
    create: {
      userId: userAId,
      planId: testPlan.id,
      status: 'ACTIVE',
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    }
  });

  await prisma.userSubscription.upsert({
    where: { userId: userBId },
    update: { planId: testPlan.id, status: 'ACTIVE' },
    create: {
      userId: userBId,
      planId: testPlan.id,
      status: 'ACTIVE',
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    }
  });

  // Setup Event for User A with future deadline
  const futureEvent = await eventService.createEvent(userAId, {
    name: 'Kapoor Silver Jubilee Anniversary',
    eventType: 'ANNIVERSARY',
    eventDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
    eventTime: '18:30',
    venue: 'Royal Orchid Pavilion, Bengaluru',
    rsvpDeadlineType: 'DAYS_BEFORE',
    rsvpDeadlineDaysBefore: 2
  });
  const eventAId = futureEvent.id;

  // Add 3 guests to eventA
  const g1 = await eventService.addNewGuestToEvent(userAId, eventAId, {
    name: 'Ananya Roy',
    whatsappNumber: '+919876540001',
    relation: 'Friend'
  });
  const g2 = await eventService.addNewGuestToEvent(userAId, eventAId, {
    name: 'Kabir Mehta',
    whatsappNumber: '+919876540002',
    relation: 'Colleague'
  });
  const g3 = await eventService.addNewGuestToEvent(userAId, eventAId, {
    name: 'Sunita Sen',
    whatsappNumber: '+919876540003',
    relation: 'Family'
  });

  // Generate invitations for the 3 guests
  await invitationService.generateInvitations(userAId, {
    eventId: eventAId,
    eventGuestIds: [g1.eventGuest.id, g2.eventGuest.id, g3.eventGuest.id]
  });

  const invListRes = await invitationService.listInvitations(userAId, { eventId: eventAId });
  const inv1 = invListRes.invitations.find((i) => i.eventGuestId === g1.eventGuest.id);
  const inv2 = invListRes.invitations.find((i) => i.eventGuestId === g2.eventGuest.id);
  const inv3 = invListRes.invitations.find((i) => i.eventGuestId === g3.eventGuest.id);

  const token1 = inv1.token;
  const token2 = inv2.token;
  const token3 = inv3.token;

  t.after(async () => {
    server.close();
    await prisma.event.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
    await prisma.guest.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
    await prisma.userSubscription.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
    await prisma.otpChallenge.deleteMany({ where: { mobile: { in: [mobileA, mobileB] } } });
    await prisma.user.deleteMany({ where: { mobile: { in: [mobileA, mobileB] } } });
  });

  // 1. Public guest can submit IN with 1 attendee
  await t.test('1. Public guest can submit IN with 1 attendee', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 1 })
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.status, 'IN');
    assert.strictEqual(body.attendeeCount, 1);
    assert.strictEqual(body.companionCount, 0);
    assert.ok(body.message.includes('confirmed'));

    const dbRecord = await prisma.rsvpResponse.findUnique({
      where: { invitationId: inv1.id }
    });
    assert.strictEqual(dbRecord.attendeeCount, 1);
    assert.strictEqual(dbRecord.companionCount, 0);
  });

  // 2. Public guest can submit IN with multiple attendees (e.g. 4)
  await t.test('2. Public guest can submit IN with multiple attendees', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 4 })
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.status, 'IN');
    assert.strictEqual(body.attendeeCount, 4);
    assert.strictEqual(body.companionCount, 3);

    const dbRecord = await prisma.rsvpResponse.findUnique({
      where: { invitationId: inv1.id }
    });
    assert.strictEqual(dbRecord.attendeeCount, 4);
    assert.strictEqual(dbRecord.companionCount, 3);
  });

  // 3. Validation: Reject invalid, negative, zero or non-integer attendee count
  await t.test('3. Backend validation rejects zero, negative, or invalid attendeeCount when status is IN', async () => {
    // 0 attendees
    const zeroRes = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 0 })
    });
    assert.strictEqual(zeroRes.status, 400);

    // Negative count
    const negRes = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: -2 })
    });
    assert.strictEqual(negRes.status, 400);

    // Non-integer string
    const stringRes = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 'abc' })
    });
    assert.strictEqual(stringRes.status, 400);

    // Exceeds max limit (>50)
    const excessRes = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 999 })
    });
    assert.strictEqual(excessRes.status, 400);
  });

  // 4. Public guest can submit OUT (REJECT with 0 attendees)
  await t.test('4. Public guest can submit OUT (REJECT), persisting attendeeCount = 0 and companionCount = 0', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token2}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'OUT', attendeeCount: 5 }) // Even if client sends attendeeCount, OUT must force 0
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.status, 'OUT');
    assert.strictEqual(body.attendeeCount, 0);
    assert.strictEqual(body.companionCount, 0);

    const dbRecord = await prisma.rsvpResponse.findUnique({
      where: { invitationId: inv2.id }
    });
    assert.strictEqual(dbRecord.status, 'OUT');
    assert.strictEqual(dbRecord.attendeeCount, 0);
    assert.strictEqual(dbRecord.companionCount, 0);
  });

  // 5. Updating attendee count
  await t.test('5. Updating attendee count on existing ACCEPT updates the record cleanly', async () => {
    // inv1 is currently IN with 4 attendees. Update to 2 attendees.
    const res = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 2 })
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.attendeeCount, 2);

    const dbRecord = await prisma.rsvpResponse.findUnique({
      where: { invitationId: inv1.id }
    });
    assert.strictEqual(dbRecord.attendeeCount, 2);
  });

  // 6. Changing ACCEPT to REJECT
  await t.test('6. Changing response from ACCEPT to REJECT removes attendees from attending total', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'OUT' })
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, 'OUT');
    assert.strictEqual(body.attendeeCount, 0);

    const dbRecord = await prisma.rsvpResponse.findUnique({
      where: { invitationId: inv1.id }
    });
    assert.strictEqual(dbRecord.status, 'OUT');
    assert.strictEqual(dbRecord.attendeeCount, 0);
  });

  // 7. Changing REJECT to ACCEPT
  await t.test('7. Changing response from REJECT to ACCEPT adds new attendee count', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 3 })
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.status, 'IN');
    assert.strictEqual(body.attendeeCount, 3);

    const dbRecord = await prisma.rsvpResponse.findUnique({
      where: { invitationId: inv1.id }
    });
    assert.strictEqual(dbRecord.status, 'IN');
    assert.strictEqual(dbRecord.attendeeCount, 3);
  });

  // 8. Duplicate / repeated submissions are idempotent and do not inflate counts
  await t.test('8. Repeated submissions for same invitation update single record without duplicate rows or count inflation', async () => {
    await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 3 })
    });

    await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 3 })
    });

    const count = await prisma.rsvpResponse.count({
      where: { invitationId: inv1.id }
    });
    assert.strictEqual(count, 1, 'There must be exactly one RsvpResponse record per invitation');
  });

  // 9. Invalid token is rejected
  await t.test('9. Non-existent token is rejected with 404', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/nonexistent_dummy_token_9999/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 1 })
    });

    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.strictEqual(body.success, false);
  });

  // 10. Invalid status value is rejected
  await t.test('10. Invalid response value (e.g. MAYBE) is rejected with 400', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token1}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'MAYBE' })
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
  });

  // 11. Submission after RSVP deadline is rejected
  await t.test('11. Submission after RSVP deadline is rejected with 400', async () => {
    const pastDeadlineEvent = await prisma.event.create({
      data: {
        userId: userAId,
        name: 'Past Deadline Celebration',
        eventType: 'OTHER',
        eventDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
        venue: 'Club House',
        rsvpDeadlineType: 'EXACT_DATE',
        rsvpDeadlineDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      }
    });

    const pastEg = await prisma.eventGuest.create({
      data: {
        eventId: pastDeadlineEvent.id,
        name: 'Rohan Verma',
        whatsappNumber: '+919876540099'
      }
    });

    const expiredInv = await prisma.invitation.create({
      data: {
        eventId: pastDeadlineEvent.id,
        eventGuestId: pastEg.id,
        token: 'expired_test_token_rsvp_suite_123'
      }
    });

    const res = await fetch(`${baseUrl}/invitations/public/${expiredInv.token}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 1 })
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.ok(body.error.includes('closed') || body.error.includes('deadline'));
  });

  // 12. Host dashboard aggregation matching prompt example: 3 accepts (3 + 2 + 4 = 9 attendees), 1 reject, 1 pending
  await t.test('12. Host dashboard aggregation exactly matches specification: 3 accepts (3, 2, 4 = 9 attendees), 1 reject, 1 pending', async () => {
    const demoEvent = await eventService.createEvent(userAId, {
      name: 'Grand Birthday & Gala',
      eventType: 'BIRTHDAY',
      eventDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      venue: 'The Grand Ballroom, Mumbai'
    });

    // 5 Guests
    const guestData = [
      { name: 'Guest Alpha', whatsappNumber: '+919100000001' },
      { name: 'Guest Beta', whatsappNumber: '+919100000002' },
      { name: 'Guest Gamma', whatsappNumber: '+919100000003' },
      { name: 'Guest Delta', whatsappNumber: '+919100000004' },
      { name: 'Guest Epsilon', whatsappNumber: '+919100000005' }
    ];

    const egList = [];
    for (const g of guestData) {
      const eg = await eventService.addNewGuestToEvent(userAId, demoEvent.id, g);
      egList.push(eg.eventGuest);
    }

    await invitationService.generateInvitations(userAId, {
      eventId: demoEvent.id,
      eventGuestIds: egList.map((e) => e.id)
    });

    const invRes = await invitationService.listInvitations(userAId, { eventId: demoEvent.id });
    const invitations = invRes.invitations;

    // Guest 1: ACCEPT with 3 attendees
    await fetch(`${baseUrl}/invitations/public/${invitations[0].token}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 3 })
    });

    // Guest 2: ACCEPT with 2 attendees
    await fetch(`${baseUrl}/invitations/public/${invitations[1].token}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 2 })
    });

    // Guest 3: ACCEPT with 4 attendees
    await fetch(`${baseUrl}/invitations/public/${invitations[2].token}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 4 })
    });

    // Guest 4: REJECT (0 attendees)
    await fetch(`${baseUrl}/invitations/public/${invitations[3].token}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'OUT' })
    });

    // Guest 5: Pending (no response submitted)

    // Query single-event summary endpoint
    const summaryRes = await fetch(`${baseUrl}/events/${demoEvent.id}/rsvp-summary`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });

    assert.strictEqual(summaryRes.status, 200);
    const summary = await summaryRes.json();

    assert.strictEqual(summary.success, true);
    assert.strictEqual(summary.eventId, demoEvent.id);
    assert.strictEqual(summary.totalInvited, 5, 'Total invited must be 5');
    assert.strictEqual(summary.acceptedResponses, 3, 'Accepted responses count must be 3');
    assert.strictEqual(summary.rejectedResponses, 1, 'Rejected responses count must be 1');
    assert.strictEqual(summary.pendingResponses, 1, 'Pending responses count must be 1');
    assert.strictEqual(summary.totalAttendingGuests, 9, 'Total attending guests sum must be 3 + 2 + 4 = 9');
    assert.strictEqual(summary.totalDeclinedInvitations, 1, 'Total declined invitations must be 1');

    // Backward-compatible keys
    assert.strictEqual(summary.totalIn, 3);
    assert.strictEqual(summary.totalOut, 1);
    assert.strictEqual(summary.totalNotResponded, 1);
  });

  // 13. Overall host dashboard summary includes totalAttendingGuests across events
  await t.test('13. Overall workspace summary (GET /events/rsvp-summary/overview) includes totalAttendingGuests', async () => {
    const res = await fetch(`${baseUrl}/events/rsvp-summary/overview`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.success, true);
    assert.strictEqual(typeof body.totalAttendingGuests, 'number');
    assert.ok(body.totalAttendingGuests >= 9, 'Total attending guests must include demo event attendees');
    assert.strictEqual(typeof body.acceptedResponses, 'number');
    assert.strictEqual(typeof body.rejectedResponses, 'number');
    assert.strictEqual(typeof body.pendingResponses, 'number');
  });

  // 14. Event without responses returns correct zero counts and full pending
  await t.test('14. Event without responses returns correct zero counts and full pending responses', async () => {
    const freshEvent = await eventService.createEvent(userAId, {
      name: 'Fresh Untouched Party',
      eventType: 'BIRTHDAY',
      eventDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      venue: 'The Palm Lawn'
    });

    await eventService.addNewGuestToEvent(userAId, freshEvent.id, {
      name: 'Fresh Guest 1',
      whatsappNumber: '+919876541111'
    });
    await eventService.addNewGuestToEvent(userAId, freshEvent.id, {
      name: 'Fresh Guest 2',
      whatsappNumber: '+919876542222'
    });

    const res = await fetch(`${baseUrl}/events/${freshEvent.id}/rsvp-summary`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });

    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.totalInvited, 2);
    assert.strictEqual(body.acceptedResponses, 0);
    assert.strictEqual(body.rejectedResponses, 0);
    assert.strictEqual(body.pendingResponses, 2);
    assert.strictEqual(body.totalAttendingGuests, 0);
    assert.strictEqual(body.totalIn, 0);
    assert.strictEqual(body.totalOut, 0);
    assert.strictEqual(body.totalNotResponded, 2);
  });

  // 15. Cross-tenant isolation: User B cannot access User A event summary
  await t.test('15. Cross-tenant isolation: User B cannot access User A event rsvp-summary', async () => {
    const res = await fetch(`${baseUrl}/events/${eventAId}/rsvp-summary`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });

    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.strictEqual(body.success, false);
  });

  // 16. Privacy protection: Aggregate summary endpoints never leak individual guest identities
  await t.test('16. Privacy protection: Single-event and overall summaries strictly return aggregates only', async () => {
    const eventRes = await fetch(`${baseUrl}/events/${eventAId}/rsvp-summary`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const eventBody = await eventRes.json();

    assert.strictEqual(eventBody.guests, undefined, 'Must not leak guest records');
    assert.strictEqual(eventBody.responses, undefined, 'Must not leak responses');
    assert.strictEqual(eventBody.guestList, undefined, 'Must not leak guest list');
    assert.strictEqual(eventBody.rsvpList, undefined, 'Must not leak rsvp list');

    const overviewRes = await fetch(`${baseUrl}/events/rsvp-summary/overview`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const overviewBody = await overviewRes.json();

    assert.strictEqual(overviewBody.guests, undefined);
    assert.strictEqual(overviewBody.responses, undefined);
  });

  // 17. Host invitation list does not leak individual RSVP responses
  await t.test('17. Host invitation list does not leak individual RSVP responses', async () => {
    const invRes = await fetch(`${baseUrl}/invitations?eventId=${eventAId}`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const invBody = await invRes.json();

    for (const inv of invBody.invitations) {
      assert.strictEqual(inv.rsvpResponse, undefined, 'Must not include individual rsvpResponse object');
      assert.strictEqual(inv.status, undefined, 'Must not include individual RSVP status');
    }
  });

  // 18. Public invitation endpoint never reveals other invitees or responses
  await t.test('18. Public invitation endpoint returns only recipient details and no other guests or responses', async () => {
    const res = await fetch(`${baseUrl}/invitations/public/${token3}`);
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.guestName, 'Sunita Sen');
    assert.strictEqual(body.rsvpStatus, null, 'Unresponded guest sees null status');
    assert.strictEqual(body.otherGuests, undefined, 'Must not expose other guests list');
    assert.strictEqual(body.responses, undefined, 'Must not expose response list');
  });
});
