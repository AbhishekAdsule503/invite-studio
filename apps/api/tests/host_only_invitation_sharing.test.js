import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import authService from '../src/services/auth.service.js';
import eventService from '../src/services/event.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '../../web/src');

test('Host-Only Invitation Sending & Sharing Enforcement Suite', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const ts = Date.now();
  const hostAEmail = `host_a_share_${ts}@example.com`;
  const hostBEmail = `host_b_share_${ts}@example.com`;

  const authA = await authService.createTestSession(hostAEmail, { name: 'Host A' });
  const authB = await authService.createTestSession(hostBEmail, { name: 'Host B' });
  const tokenA = authA.accessToken;
  const tokenB = authB.accessToken;
  const userAId = authA.user.id;
  const userBId = authB.user.id;

  let eventAId = '';
  let eventGuest1Id = '';
  let eventGuest2Id = '';
  let invitationId = '';
  let invitationToken = '';

  const event = await eventService.createEvent(userAId, {
    name: 'Host-Only Invitation Celebration',
    eventType: 'WEDDING',
    eventDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
    eventTime: '19:30',
    venue: 'Taj Mahal Palace, Mumbai',
    rsvpDeadlineType: 'DAYS_BEFORE',
    rsvpDeadlineDaysBefore: 2
  });
  eventAId = event.id;

  const eg1 = await eventService.addNewGuestToEvent(userAId, eventAId, {
    name: 'Guest Recipient One',
    whatsappNumber: `+9198001${String(ts).slice(-5)}`,
    saveToMyGuests: false
  });
  eventGuest1Id = eg1.eventGuest.id;

  const eg2 = await eventService.addNewGuestToEvent(userAId, eventAId, {
    name: 'Guest Recipient Two',
    whatsappNumber: `+9198002${String(ts).slice(-5)}`,
    saveToMyGuests: false
  });
  eventGuest2Id = eg2.eventGuest.id;

  t.after(async () => {
    try {
      await prisma.rsvpResponse.deleteMany({ where: { invitation: { event: { userId: { in: [userAId, userBId] } } } } });
      await prisma.invitation.deleteMany({ where: { event: { userId: { in: [userAId, userBId] } } } });
      await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: [userAId, userBId] } } } });
      await prisma.event.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
      await prisma.guest.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
      await prisma.userSubscription.deleteMany({ where: { userId: { in: [userAId, userBId] } } });
      await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  await t.test('1. Authenticated host can create an invitation for selected guests', async () => {
    const res = await fetch(`${baseUrl}/invitations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({
        eventId: eventAId,
        eventGuestIds: [eventGuest1Id],
        customMessage: 'Dear {{guestName}}, welcome to {{eventName}}. RSVP: {{invitationUrl}}'
      })
    });
    assert.strictEqual(res.status, 201);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.generatedCount, 1);
  });

  await t.test('2 & 3. Authorized host can use WhatsApp sharing workflow & mark invitation sent', async () => {
    const listRes = await fetch(`${baseUrl}/invitations?eventId=${eventAId}`, {
      headers: {
        Authorization: `Bearer ${tokenA}`,
        Origin: 'https://asocialtoolkit.com'
      }
    });
    assert.strictEqual(listRes.status, 200);
    const listBody = await listRes.json();
    assert.strictEqual(listBody.invitations.length, 1);

    const inv = listBody.invitations[0];
    invitationId = inv.id;
    invitationToken = inv.token;

    assert.ok(inv.invitationUrl.startsWith('https://asocialtoolkit.com/invite/'));
    assert.ok(inv.whatsAppUrl.startsWith('https://wa.me/'));
    assert.ok(inv.formattedMessage.includes(inv.invitationUrl));

    // Host marks invitation as sent
    const sendRes = await fetch(`${baseUrl}/invitations/${invitationId}/mark-sent`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.strictEqual(sendRes.status, 200);
    const sendBody = await sendRes.json();
    assert.strictEqual(sendBody.invitation.whatsappStatus, 'SENT');
    assert.ok(sendBody.invitation.sentAt);
  });

  await t.test('4, 5, 6 & 7. Guest can open existing invitation, Accept/Reject, submit attendee count, and update RSVP before deadline', async () => {
    // 4. Open public invitation without auth
    const pubRes = await fetch(`${baseUrl}/invitations/public/${invitationToken}`);
    assert.strictEqual(pubRes.status, 200);
    const pubBody = await pubRes.json();
    assert.strictEqual(pubBody.success, true);
    assert.strictEqual(pubBody.guestName, 'Guest Recipient One');
    assert.strictEqual(pubBody.eventName, 'Host-Only Invitation Celebration');
    // Public payload must NOT expose host sharing URLs or tenant identifiers
    assert.strictEqual(pubBody.invitationUrl, undefined);
    assert.strictEqual(pubBody.whatsAppUrl, undefined);
    assert.strictEqual(pubBody.userId, undefined);
    assert.strictEqual(pubBody.eventGuestId, undefined);

    // 5 & 6. Guest submits Accept (IN) with attendeeCount = 4
    const rsvpInRes = await fetch(`${baseUrl}/invitations/public/${invitationToken}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 4 })
    });
    assert.strictEqual(rsvpInRes.status, 200);
    const rsvpInBody = await rsvpInRes.json();
    assert.strictEqual(rsvpInBody.status, 'IN');
    assert.strictEqual(rsvpInBody.attendeeCount, 4);
    assert.strictEqual(rsvpInBody.companionCount, 3);

    // 7. Guest updates RSVP to Decline (OUT) before deadline
    const rsvpOutRes = await fetch(`${baseUrl}/invitations/public/${invitationToken}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'OUT' })
    });
    assert.strictEqual(rsvpOutRes.status, 200);
    const rsvpOutBody = await rsvpOutRes.json();
    assert.strictEqual(rsvpOutBody.status, 'OUT');
    assert.strictEqual(rsvpOutBody.attendeeCount, 0);

    // Guest updates back to IN with 2 attendees
    const rsvpIn2Res = await fetch(`${baseUrl}/invitations/public/${invitationToken}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN', attendeeCount: 2 })
    });
    assert.strictEqual(rsvpIn2Res.status, 200);
    assert.strictEqual((await rsvpIn2Res.json()).attendeeCount, 2);
  });

  await t.test('8, 9, 10 & 11. Guest (no auth or public token as Bearer) cannot access host APIs, create, or send invitations', async () => {
    const authHeadersAttempts = [
      {}, // Unauthenticated guest
      { Authorization: `Bearer ${invitationToken}` }, // Public invitation token masquerading as JWT
      { Authorization: 'Bearer invalid.jwt.token' } // Tampered JWT
    ];

    for (const extraHeaders of authHeadersAttempts) {
      const headers = { 'Content-Type': 'application/json', ...extraHeaders };

      // 8. Cannot list or get host invitations
      assert.strictEqual((await fetch(`${baseUrl}/invitations?eventId=${eventAId}`, { headers })).status, 401);
      assert.strictEqual((await fetch(`${baseUrl}/invitations/${invitationId}`, { headers })).status, 401);

      // 9. Cannot create new invitations
      assert.strictEqual(
        (await fetch(`${baseUrl}/invitations`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ eventId: eventAId, eventGuestIds: [eventGuest2Id] })
        })).status,
        401
      );

      // 10. Cannot send/mark-sent, update, delete invitations or add guests to event
      assert.strictEqual(
        (await fetch(`${baseUrl}/invitations/${invitationId}/mark-sent`, { method: 'POST', headers })).status,
        401
      );
      assert.strictEqual(
        (await fetch(`${baseUrl}/invitations/${invitationId}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ personalizedMessage: 'Tampered' })
        })).status,
        401
      );
      assert.strictEqual(
        (await fetch(`${baseUrl}/invitations/${invitationId}`, { method: 'DELETE', headers })).status,
        401
      );
      assert.strictEqual(
        (await fetch(`${baseUrl}/events/${eventAId}/guests/new`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Unauthorized Friend', whatsappNumber: '+919899999999' })
        })).status,
        401
      );
    }
  });

  await t.test('12. Host B cannot view, create, send, update, or delete Host A invitations', async () => {
    const headersB = { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` };

    assert.strictEqual((await fetch(`${baseUrl}/invitations?eventId=${eventAId}`, { headers: headersB })).status, 404);
    assert.strictEqual((await fetch(`${baseUrl}/invitations/${invitationId}`, { headers: headersB })).status, 404);
    assert.strictEqual(
      (await fetch(`${baseUrl}/invitations`, {
        method: 'POST',
        headers: headersB,
        body: JSON.stringify({ eventId: eventAId, eventGuestIds: [eventGuest2Id] })
      })).status,
      404
    );
    assert.strictEqual(
      (await fetch(`${baseUrl}/invitations/${invitationId}/mark-sent`, { method: 'POST', headers: headersB })).status,
      404
    );
    assert.strictEqual(
      (await fetch(`${baseUrl}/invitations/${invitationId}`, {
        method: 'PUT',
        headers: headersB,
        body: JSON.stringify({ personalizedMessage: 'Hijack' })
      })).status,
      404
    );
    assert.strictEqual(
      (await fetch(`${baseUrl}/invitations/${invitationId}`, { method: 'DELETE', headers: headersB })).status,
      404
    );
  });

  await t.test('13 & 14. Guest-facing frontend pages & templates contain ZERO sharing/sending controls while host pages keep WhatsApp workflow', async () => {
    const guestFiles = [
      path.join(WEB_ROOT, 'app/invite/[token]/page.tsx'),
      path.join(WEB_ROOT, 'components/invitations/templates/UniversalLuxuryInvitation.tsx'),
      path.join(WEB_ROOT, 'components/invitations/templates/WeddingTemplate.tsx'),
      path.join(WEB_ROOT, 'components/invitations/templates/AnniversaryTemplate.tsx'),
      path.join(WEB_ROOT, 'components/invitations/templates/DefaultInvitationTemplate.tsx'),
      path.join(WEB_ROOT, 'components/invitations/templates/UnavailableTemplateFallback.tsx')
    ];

    const forbiddenPatterns = [
      /navigator\.share/,
      /navigator\.clipboard/,
      /\bShare2\b/,
      /Share Invitation/i,
      /Link Copied/i,
      /wa\.me\//i,
      /Send Invitation/i,
      /Invite Someone/i,
      /Forward Invitation/i,
      /QRCode/i
    ];

    for (const filePath of guestFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const pattern of forbiddenPatterns) {
        assert.strictEqual(
          pattern.test(content),
          false,
          `Guest file ${path.basename(filePath)} must NOT contain sharing/sending pattern ${pattern}`
        );
      }
    }

    // Confirm host pages/modals STILL preserve WhatsApp sharing & copy link functionality
    const hostInvitationsPage = fs.readFileSync(path.join(WEB_ROOT, 'app/(dashboard)/invitations/page.tsx'), 'utf8');
    const hostStepperModal = fs.readFileSync(path.join(WEB_ROOT, 'components/invitations/WhatsAppDispatchStepperModal.tsx'), 'utf8');
    assert.ok(hostInvitationsPage.includes('handleCopyLink'), 'Host invitations page retains copy link');
    assert.ok(hostStepperModal.includes('wa.me/'), 'Host WhatsApp stepper retains wa.me link dispatch');
  });
});
