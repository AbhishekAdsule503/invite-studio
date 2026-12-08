import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ExcelJS from 'exceljs';
import { createApp } from '../src/app.js';
import prisma from '../src/database/prisma.js';
import { config } from '../src/config/env.js';
import mailService from '../src/services/mail.service.js';
import authService from '../src/services/auth.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../');

test('Privacy Policy, Terms & Contact Data Consent Management System', async (t) => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const ts = Date.now();
  const createdUserIds = [];
  const createdEmails = [];

  // Mock mailService.sendOtpEmail to capture OTPs without real SMTP calls
  const origSendOtpEmail = mailService.sendOtpEmail.bind(mailService);
  let latestOtp = null;
  mailService.sendOtpEmail = async ({ to, otp }) => {
    latestOtp = otp;
    return { success: true, messageId: `mock_${ts}_${to}` };
  };

  async function assignFamilyPlusSub(userId) {
    const familyPlusPlan = await prisma.subscriptionPlan.findFirst({
      where: { code: 'FAMILY_PLUS', isActive: true }
    });
    assert.ok(familyPlusPlan, 'FAMILY_PLUS plan must exist');
    await prisma.userSubscription.upsert({
      where: { userId },
      create: {
        userId,
        planId: familyPlusPlan.id,
        status: 'ACTIVE',
        billingCycle: 'YEARLY',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      },
      update: {
        planId: familyPlusPlan.id,
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      }
    });
  }

  async function registerViaHttp({ email, name, consents }) {
    createdEmails.push(email);
    const sendRes = await fetch(`${baseUrl}/auth/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        name,
        isRegistration: true,
        consents
      })
    });
    const sendBody = await sendRes.json();
    assert.strictEqual(sendRes.status, 200, `Expected OTP send 200, got ${sendRes.status}: ${JSON.stringify(sendBody)}`);

    const verifyRes = await fetch(`${baseUrl}/auth/verify-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        otp: latestOtp,
        name,
        consents
      })
    });
    const verifyBody = await verifyRes.json();
    assert.strictEqual(verifyRes.status, 200, `Expected OTP verify 200, got ${verifyRes.status}: ${JSON.stringify(verifyBody)}`);
    createdUserIds.push(verifyBody.user.id);
    return verifyBody;
  }

  async function buildTestExcelBuffer(rows) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Guests');
    ws.addRow(['Full Name *', 'WhatsApp Number *', 'Email', 'Address', 'Relation']);
    for (const r of rows) {
      ws.addRow([r.fullName, r.whatsappNumber, r.email || '', r.address || '', r.relation || 'Friend']);
    }
    return wb.xlsx.writeBuffer();
  }

  const origContactVersion = config.legal.contactConsentVersion;

  t.after(async () => {
    mailService.sendOtpEmail = origSendOtpEmail;
    config.legal.contactConsentVersion = origContactVersion;
    try {
      if (createdEmails.length > 0) {
        await prisma.otpChallenge.deleteMany({
          where: { mobile: { in: createdEmails.map((e) => `email:${e.toLowerCase()}`) } }
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.consentAuditEvent.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.userConsent.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.supportTicket.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
        await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: createdUserIds } } } });
        await prisma.invitation.deleteMany({ where: { event: { userId: { in: createdUserIds } } } });
        await prisma.event.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.guest.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.userSubscription.deleteMany({ where: { userId: { in: createdUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
    } finally {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await prisma.$disconnect();
    }
  });

  // 1-2. Registration rejection without Privacy Policy or Terms
  await t.test('1-2. Registration is blocked without Privacy Policy or Terms & Conditions acceptance', async () => {
    const emailNoPrivacy = `consent_noprivacy_${ts}@example.com`;
    const emailNoTerms = `consent_noterms_${ts}@example.com`;

    const resNoPrivacy = await fetch(`${baseUrl}/auth/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: emailNoPrivacy,
        name: 'No Privacy User',
        isRegistration: true,
        consents: { privacyPolicyAccepted: false, termsAccepted: true }
      })
    });
    assert.strictEqual(resNoPrivacy.status, 400);
    const bodyNoPrivacy = await resNoPrivacy.json();
    assert.strictEqual(bodyNoPrivacy.code, 'REGISTRATION_CONSENT_REQUIRED');

    const resNoTerms = await fetch(`${baseUrl}/auth/send-email-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: emailNoTerms,
        name: 'No Terms User',
        isRegistration: true,
        consents: { privacyPolicyAccepted: true, termsAccepted: false }
      })
    });
    assert.strictEqual(resNoTerms.status, 400);
    const bodyNoTerms = await resNoTerms.json();
    assert.strictEqual(bodyNoTerms.code, 'REGISTRATION_CONSENT_REQUIRED');

    // Also test direct verifyEmailOtpAndLogin bypass attempt for brand-new user without consents
    const otpService = (await import('../src/services/otp.service.js')).default;
    const origVerify = otpService.verifyEmailOtp;
    otpService.verifyEmailOtp = async () => true;
    try {
      await assert.rejects(
        () =>
          authService.verifyEmailOtpAndLogin(`direct_bypass_${ts}@example.com`, '12345', {
            name: 'Bypass Host'
          }),
        (err) => err.statusCode === 400 && err.code === 'REGISTRATION_CONSENT_REQUIRED'
      );
      const leaked = await prisma.user.findFirst({ where: { email: `direct_bypass_${ts}@example.com` } });
      assert.strictEqual(leaked, null, 'User must NOT be persisted without registration consents');
    } finally {
      otpService.verifyEmailOtp = origVerify;
    }
  });

  // 3-5. Registration without contact consent succeeds & Privacy/Terms alone do NOT unlock contacts
  let noContactUser;
  let noContactToken;
  let noContactEventId;

  await t.test('3-5. Registering with Privacy+Terms only succeeds with promo WITHDRAWN and blocks all contact APIs (403)', async () => {
    const email = `consent_nocontact_${ts}@example.com`;
    const reg = await registerViaHttp({
      email,
      name: 'Privacy Only Host',
      consents: {
        privacyPolicyAccepted: true,
        termsAccepted: true,
        contactConsentGranted: false,
        promotionalConsentGranted: false
      }
    });

    noContactUser = reg.user;
    noContactToken = reg.accessToken;

    assert.strictEqual(reg.user.consents.hasPrivacyPolicy, true);
    assert.strictEqual(reg.user.consents.hasTerms, true);
    assert.strictEqual(reg.user.consents.hasContactConsent, false);
    assert.strictEqual(reg.user.consents.hasPromotionalConsent, false);

    // Give active subscription so subscription check doesn't mask consent check (tests must prove CONTACT_CONSENT_REQUIRED)
    await assignFamilyPlusSub(noContactUser.id);

    // Verify GET /consents state & audit logs
    const consentRes = await fetch(`${baseUrl}/consents`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    });
    assert.strictEqual(consentRes.status, 200);
    const consentBody = await consentRes.json();
    assert.strictEqual(consentBody.summary.hasPrivacyPolicy, true);
    assert.strictEqual(consentBody.summary.hasTerms, true);
    assert.strictEqual(consentBody.summary.hasContactConsent, false);
    assert.strictEqual(consentBody.summary.hasPromotionalConsent, false);
    assert.strictEqual(consentBody.consents.PROMOTIONAL_COMMUNICATION.status, 'WITHDRAWN');

    // Unrelated event creation & viewing MUST still work without contact consent
    const evCreateRes = await fetch(`${baseUrl}/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({
        name: 'Consent Free Event',
        eventType: 'BIRTHDAY',
        eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        venue: 'City Hall'
      })
    });
    assert.strictEqual(evCreateRes.status, 201);
    const evBody = await evCreateRes.json();
    noContactEventId = evBody.event.id;

    // All contact access endpoints must return 403 CONTACT_CONSENT_REQUIRED
    const listRes = await fetch(`${baseUrl}/guests`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    });
    assert.strictEqual(listRes.status, 403);
    assert.strictEqual((await listRes.json()).code, 'CONTACT_CONSENT_REQUIRED');

    const createGuestRes = await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ fullName: 'Blocked Guest', whatsappNumber: '+919988776655' })
    });
    assert.strictEqual(createGuestRes.status, 403);
    assert.strictEqual((await createGuestRes.json()).code, 'CONTACT_CONSENT_REQUIRED');

    const evGuestsRes = await fetch(`${baseUrl}/events/${noContactEventId}/guests`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    });
    assert.strictEqual(evGuestsRes.status, 403);
    assert.strictEqual((await evGuestsRes.json()).code, 'CONTACT_CONSENT_REQUIRED');

    const evAddGuestRes = await fetch(`${baseUrl}/events/${noContactEventId}/guests/new`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ name: 'Blocked Event Guest', whatsappNumber: '+919988776655' })
    });
    assert.strictEqual(evAddGuestRes.status, 403);
    assert.strictEqual((await evAddGuestRes.json()).code, 'CONTACT_CONSENT_REQUIRED');

    const remRes = await fetch(`${baseUrl}/reminders/upcoming`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    });
    assert.strictEqual(remRes.status, 403);
    assert.strictEqual((await remRes.json()).code, 'CONTACT_CONSENT_REQUIRED');

    // Multipart Excel upload before consent MUST fail with 403 before processing
    const xlsxBuffer = await buildTestExcelBuffer([{ fullName: 'Import One', whatsappNumber: '+919876500001' }]);
    const fd = new FormData();
    fd.append('file', new Blob([xlsxBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'guests.xlsx');
    const previewRes = await fetch(`${baseUrl}/guests/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${noContactToken}` },
      body: fd
    });
    assert.strictEqual(previewRes.status, 403);
    assert.strictEqual((await previewRes.json()).code, 'CONTACT_CONSENT_REQUIRED');
  });

  // 6-11. Granting contact consent unlocks CRUD, Excel preview, host declaration requirement, event assignment & reminders
  let createdGuestId;
  await t.test('6-11. Granting contact consent persists DB record & unlocks guest CRUD, Excel preview, Host Declaration & reminders', async () => {
    const grantRes = await fetch(`${baseUrl}/consents/grant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`,
        'User-Agent': 'ConsentTestRunner/1.0'
      },
      body: JSON.stringify({
        consentType: 'CONTACT_DATA_PROCESSING',
        source: 'MY_GUESTS_PAGE'
      })
    });
    assert.strictEqual(grantRes.status, 200);
    const grantBody = await grantRes.json();
    assert.strictEqual(grantBody.summary.hasContactConsent, true);
    assert.strictEqual(grantBody.consents.CONTACT_DATA_PROCESSING.status, 'GRANTED');
    assert.strictEqual(grantBody.consents.CONTACT_DATA_PROCESSING.policyVersion, config.legal.contactConsentVersion);
    assert.ok(grantBody.consents.CONTACT_DATA_PROCESSING.grantedAt);

    // Guest CRUD works now
    const createRes = await fetch(`${baseUrl}/guests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({
        fullName: 'Consented Guest',
        whatsappNumber: '+919988776644',
        birthDate: new Date().toISOString()
      })
    });
    assert.strictEqual(createRes.status, 201);
    createdGuestId = (await createRes.json()).guest.id;

    // Reminders query succeeds now
    const remRes = await fetch(`${baseUrl}/reminders/upcoming?daysAhead=14`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    });
    assert.strictEqual(remRes.status, 200);

    // Event guest list works now
    const evAssignRes = await fetch(`${baseUrl}/events/${noContactEventId}/guests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ guestIds: [createdGuestId] })
    });
    assert.strictEqual(evAssignRes.status, 200);

    // Excel import preview succeeds
    const xlsxBuffer = await buildTestExcelBuffer([{ fullName: 'Excel Declared Guest', whatsappNumber: '+919876500009' }]);
    const fd = new FormData();
    fd.append('file', new Blob([xlsxBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'guests.xlsx');
    const previewRes = await fetch(`${baseUrl}/guests/import/preview`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${noContactToken}` },
      body: fd
    });
    assert.strictEqual(previewRes.status, 200);
    const previewBody = await previewRes.json();
    assert.strictEqual(previewBody.validCount, 1);

    const validRows = previewBody.rows.filter((r) => r.status === 'VALID');

    // Confirm import WITHOUT hostDeclarationAccepted MUST fail with 400 HOST_DECLARATION_REQUIRED
    const confirmNoDecl = await fetch(`${baseUrl}/guests/import/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ rows: validRows, hostDeclarationAccepted: false })
    });
    assert.strictEqual(confirmNoDecl.status, 400);
    assert.strictEqual((await confirmNoDecl.json()).code, 'HOST_DECLARATION_REQUIRED');

    // Confirm import WITH hostDeclarationAccepted: true succeeds and records separate declaration
    const confirmOk = await fetch(`${baseUrl}/guests/import/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ rows: validRows, hostDeclarationAccepted: true })
    });
    assert.strictEqual(confirmOk.status, 200);
    const confirmBody = await confirmOk.json();
    assert.strictEqual(confirmBody.importedCount, 1);

    const declAudit = await prisma.consentAuditEvent.findFirst({
      where: {
        userId: noContactUser.id,
        consentType: 'HOST_GUEST_DATA_DECLARATION',
        action: 'DECLARATION_CONFIRMED'
      }
    });
    assert.ok(declAudit, 'Host guest declaration must be recorded separately in audit log');
  });

  // 12-13. Existing user migration safety (zero auto-consent; existing contacts preserved; grant unlocks)
  await t.test('12-13. Pre-existing user receives NO auto-consent, existing contacts preserved, explicit grant unlocks', async () => {
    const legacyEmail = `legacy_user_${ts}@example.com`;
    createdEmails.push(legacyEmail);

    // Simulate pre-existing user row created BEFORE consent system with existing contacts & subscription
    const legacyUser = await prisma.user.create({
      data: {
        email: legacyEmail,
        name: 'Legacy Host',
        emailVerifiedAt: new Date(),
        role: 'HOST',
        isActive: true
      }
    });
    createdUserIds.push(legacyUser.id);
    await assignFamilyPlusSub(legacyUser.id);

    const legacyGuest = await prisma.guest.create({
      data: {
        userId: legacyUser.id,
        fullName: 'Preserved Legacy Guest',
        whatsappNumber: '+919811112222',
        isPermanent: true
      }
    });

    const session = await authService.createTestSession(legacyEmail, { skipConsents: true });
    const legacyToken = session.accessToken;

    // Must be blocked initially
    const blockedRes = await fetch(`${baseUrl}/guests`, {
      headers: { Authorization: `Bearer ${legacyToken}` }
    });
    assert.strictEqual(blockedRes.status, 403);
    assert.strictEqual((await blockedRes.json()).code, 'CONTACT_CONSENT_REQUIRED');

    // Grant contact consent explicitly
    const grantRes = await fetch(`${baseUrl}/consents/grant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${legacyToken}`
      },
      body: JSON.stringify({
        consentType: 'CONTACT_DATA_PROCESSING',
        source: 'MY_GUESTS_PAGE'
      })
    });
    assert.strictEqual(grantRes.status, 200);

    // Existing preserved contacts are immediately readable
    const listRes = await fetch(`${baseUrl}/guests`, {
      headers: { Authorization: `Bearer ${legacyToken}` }
    });
    assert.strictEqual(listRes.status, 200);
    const listBody = await listRes.json();
    assert.strictEqual(listBody.guests.length, 1);
    assert.strictEqual(listBody.guests[0].id, legacyGuest.id);
  });

  // 14-18. Withdrawal, promotional independence, re-consent, version bump re-consent & deletion request
  await t.test('14-18. Consent withdrawal blocks contacts while preserving data; promo independent; re-consent & version bump enforced; deletion ticket works', async () => {
    // Enable promo first
    await fetch(`${baseUrl}/consents/grant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ consentType: 'PROMOTIONAL_COMMUNICATION', source: 'PRIVACY_SETTINGS' })
    });

    // Withdraw promotional consent independently -> contact consent must stay GRANTED
    const withdrawPromo = await fetch(`${baseUrl}/consents/withdraw`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ consentType: 'PROMOTIONAL_COMMUNICATION', source: 'PRIVACY_SETTINGS' })
    });
    assert.strictEqual(withdrawPromo.status, 200);
    const promoBody = await withdrawPromo.json();
    assert.strictEqual(promoBody.summary.hasPromotionalConsent, false);
    assert.strictEqual(promoBody.summary.hasContactConsent, true);

    // Withdraw CONTACT_DATA_PROCESSING -> immediately blocks contact endpoints without deleting guest records
    const withdrawContact = await fetch(`${baseUrl}/consents/withdraw`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ consentType: 'CONTACT_DATA_PROCESSING', source: 'PRIVACY_SETTINGS' })
    });
    assert.strictEqual(withdrawContact.status, 200);
    const wcBody = await withdrawContact.json();
    assert.strictEqual(wcBody.summary.hasContactConsent, false);
    assert.strictEqual(wcBody.summary.contactConsentReason, 'WITHDRAWN');

    // Guest data preserved in DB
    const dbCount = await prisma.guest.count({ where: { userId: noContactUser.id } });
    assert.strictEqual(dbCount, 2, 'Withdrawal must preserve existing guest rows until user requests deletion');

    // Contact endpoints & event viewing/consent routes behavior after withdrawal
    assert.strictEqual(
      (await fetch(`${baseUrl}/guests`, { headers: { Authorization: `Bearer ${noContactToken}` } })).status,
      403
    );
    assert.strictEqual(
      (await fetch(`${baseUrl}/events/${noContactEventId}/guests`, { headers: { Authorization: `Bearer ${noContactToken}` } })).status,
      403
    );
    assert.strictEqual(
      (await fetch(`${baseUrl}/reminders/upcoming`, { headers: { Authorization: `Bearer ${noContactToken}` } })).status,
      403
    );
    assert.strictEqual(
      (await fetch(`${baseUrl}/events/${noContactEventId}`, { headers: { Authorization: `Bearer ${noContactToken}` } })).status,
      200,
      'Non-contact event route must still work after contact withdrawal'
    );

    // Re-consent restores access and logs RE_CONSENTED
    const reconsentRes = await fetch(`${baseUrl}/consents/grant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ consentType: 'CONTACT_DATA_PROCESSING', source: 'PRIVACY_SETTINGS' })
    });
    assert.strictEqual(reconsentRes.status, 200);
    assert.strictEqual(
      (await fetch(`${baseUrl}/guests`, { headers: { Authorization: `Bearer ${noContactToken}` } })).status,
      200
    );

    const reconsentAudit = await prisma.consentAuditEvent.findFirst({
      where: { userId: noContactUser.id, consentType: 'CONTACT_DATA_PROCESSING', action: 'RE_CONSENTED' }
    });
    assert.ok(reconsentAudit, 'Re-consenting after withdrawal must log RE_CONSENTED event');

    // Policy version bump triggers re-consent requirement
    config.legal.contactConsentVersion = '2027-01-v2';
    const staleRes = await fetch(`${baseUrl}/guests`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    });
    assert.strictEqual(staleRes.status, 403);
    const staleBody = await staleRes.json();
    assert.strictEqual(staleBody.code, 'CONTACT_CONSENT_REQUIRED');

    const stateCheck = await (await fetch(`${baseUrl}/consents`, {
      headers: { Authorization: `Bearer ${noContactToken}` }
    })).json();
    assert.strictEqual(stateCheck.summary.contactConsentReason, 'VERSION_OUTDATED');

    // Data deletion request submission creates ticket & audit log
    const delRes = await fetch(`${baseUrl}/consents/deletion-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${noContactToken}`
      },
      body: JSON.stringify({ scope: 'CONTACTS', notes: 'Remove imported guests please' })
    });
    assert.strictEqual(delRes.status, 201);
    const delBody = await delRes.json();
    assert.ok(delBody.ticketId);
  });

  // Frontend static verification checks
  await t.test('19. Frontend verification: registration checkboxes unchecked, settings page & guest RSVP notices present', async () => {
    const loginSource = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/(auth)/login/page.tsx'), 'utf8');
    const settingsSource = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/(dashboard)/settings/page.tsx'), 'utf8');
    const privacySource = fs.readFileSync(path.join(repoRoot, 'apps/web/src/app/privacy/page.tsx'), 'utf8');
    const weddingSource = fs.readFileSync(path.join(repoRoot, 'apps/web/src/components/invitations/templates/WeddingTemplate.tsx'), 'utf8');

    assert.ok(loginSource.includes('useState(false)'), 'Registration checkboxes must default unchecked');
    assert.ok(loginSource.includes('I have read and agree to the'), 'Privacy & Terms checkbox labels must exist');
    assert.ok(loginSource.includes('href="/privacy"'), 'Privacy Policy link must exist on login/registration');
    assert.ok(loginSource.includes('href="/terms"'), 'Terms link must exist on login/registration');

    assert.ok(settingsSource.includes('Privacy &amp; Consent Preferences') || settingsSource.includes('Privacy & Consent Preferences'));
    assert.ok(settingsSource.includes('Withdraw Contact Consent'));
    assert.ok(settingsSource.includes('Submit Data Deletion Request'));

    assert.ok(privacySource.includes('[Registered Entity Name / Legal Operator Placeholder]'));
    assert.ok(weddingSource.includes('never used for promotional marketing'));
  });
});
