import test from 'node:test';
import assert from 'node:assert';
import prisma from '../src/database/prisma.js';
import subscriptionService from '../src/services/subscription.service.js';
import { AuthService } from '../src/services/auth.service.js';
import workspaceService from '../src/services/workspace.service.js';
import guestService from '../src/services/guest.service.js';
import eventService from '../src/services/event.service.js';
import * as consentService from '../src/services/consent.service.js';

test('A Social Toolkit - 3 Paid Subscription Plans & Entitlements Test Suite', async (t) => {
  let userPersonal;
  let userFamily;
  let userFamilyPlus;
  let userFreeHistorical;
  let userNewRegistered;
  let workspaceGuest;

  const authService = new AuthService();
  const testSuffix = Date.now();

  t.before(async () => {
    // 1. Create test users
    userPersonal = await prisma.user.create({
      data: {
        mobile: `+9192100${String(testSuffix).slice(-5)}`,
        name: 'Personal Plan Host',
        email: `personal_${testSuffix}@example.com`
      }
    });

    userFamily = await prisma.user.create({
      data: {
        mobile: `+9193100${String(testSuffix).slice(-5)}`,
        name: 'Family Plan Host',
        email: `family_${testSuffix}@example.com`
      }
    });

    userFamilyPlus = await prisma.user.create({
      data: {
        mobile: `+9194100${String(testSuffix).slice(-5)}`,
        name: 'Family Plus Plan Host',
        email: `familyplus_${testSuffix}@example.com`
      }
    });

    userFreeHistorical = await prisma.user.create({
      data: {
        mobile: `+9195100${String(testSuffix).slice(-5)}`,
        name: 'Historical Free User',
        email: `free_hist_${testSuffix}@example.com`
      }
    });

    workspaceGuest = await prisma.user.create({
      data: {
        mobile: `+9196100${String(testSuffix).slice(-5)}`,
        name: 'Workspace Collaborator',
        email: `collab_${testSuffix}@example.com`
      }
    });

    // 2. Fetch plans
    const [personalPlan, familyPlan, familyPlusPlan, freePlan] = await Promise.all([
      prisma.subscriptionPlan.findUnique({ where: { code: 'PERSONAL' } }),
      prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY' } }),
      prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY_PLUS' } }),
      prisma.subscriptionPlan.findUnique({ where: { code: 'FREE' } })
    ]);

    // 3. Assign subscriptions
    await prisma.userSubscription.create({
      data: {
        userId: userPersonal.id,
        planId: personalPlan.id,
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      }
    });

    await prisma.userSubscription.create({
      data: {
        userId: userFamily.id,
        planId: familyPlan.id,
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      }
    });

    await prisma.userSubscription.create({
      data: {
        userId: userFamilyPlus.id,
        planId: familyPlusPlan.id,
        status: 'ACTIVE',
        billingCycle: 'MONTHLY',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      }
    });

    if (freePlan) {
      await prisma.userSubscription.create({
        data: {
          userId: userFreeHistorical.id,
          planId: freePlan.id,
          status: 'ACTIVE',
          billingCycle: 'MONTHLY',
          startsAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
          expiresAt: new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000)
        }
      });
    }
  });

  t.after(async () => {
    const userIds = [
      userPersonal?.id,
      userFamily?.id,
      userFamilyPlus?.id,
      userFreeHistorical?.id,
      userNewRegistered?.id,
      workspaceGuest?.id
    ].filter(Boolean);

    if (userIds.length > 0) {
      try {
        await prisma.workspaceMember.deleteMany({ where: { workspaceId: { in: userIds } } });
        await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: userIds } } } });
        await prisma.invitation.deleteMany({ where: { event: { userId: { in: userIds } } } });
        await prisma.event.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.guest.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.subscriptionHistory.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.paymentTransaction.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.userSubscription.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      } catch {
        // Ignore cleanup errors
      }
    }
  });

  await t.test('1. Catalog API returns exactly the 3 paid plans (Free removed)', async () => {
    const plans = await subscriptionService.getAvailablePlans();
    assert.strictEqual(plans.length, 3, 'Must return exactly 3 active plans');

    const codes = plans.map((p) => p.code);
    assert.deepStrictEqual(codes, ['PERSONAL', 'FAMILY', 'FAMILY_PLUS']);
    assert.strictEqual(codes.includes('FREE'), false, 'FREE plan must not be returned');
    assert.strictEqual(codes.includes('TRIAL'), false, 'TRIAL plan must not be returned');

    // Personal details
    const personal = plans.find((p) => p.code === 'PERSONAL');
    assert.strictEqual(personal.priceMonthly, 9900);
    assert.strictEqual(personal.maxContacts, 200);
    assert.strictEqual(personal.maxCampaignsPerMonth, 2);
    assert.strictEqual(personal.maxAutomatedWhatsApp, 0);
    assert.strictEqual(personal.maxWorkspaceMembers, 1);
    assert.strictEqual(personal.hasReminders, false);

    // Family details
    const family = plans.find((p) => p.code === 'FAMILY');
    assert.strictEqual(family.priceMonthly, 19900);
    assert.strictEqual(family.maxContacts, 500);
    assert.strictEqual(family.maxCampaignsPerMonth, 5);
    assert.strictEqual(family.maxAutomatedWhatsApp, 0);
    assert.strictEqual(family.maxWorkspaceMembers, 1);
    assert.strictEqual(family.hasReminders, true);

    // Family Plus details
    const familyPlus = plans.find((p) => p.code === 'FAMILY_PLUS');
    assert.strictEqual(familyPlus.priceMonthly, 39900);
    assert.strictEqual(familyPlus.maxContacts, 1000);
    assert.strictEqual(familyPlus.maxCampaignsPerMonth, 8);
    assert.strictEqual(familyPlus.maxAutomatedWhatsApp, 500);
    assert.strictEqual(familyPlus.maxWorkspaceMembers, 2);
    assert.strictEqual(familyPlus.hasReminders, true);
    assert.strictEqual(familyPlus.canCustomBranding, true);
    assert.strictEqual(familyPlus.hasPrioritySupport, true);
  });

  await t.test('2. New user registration: No automatic Free or Trial plan assigned', async () => {
    const newEmail = `fresh_user_${testSuffix}@example.com`;
    const otp = '987654';

    // Mock verifyEmailOtp in otpService temporarily
    const otpModule = (await import('../src/services/otp.service.js')).default;
    const origVerify = otpModule.verifyEmailOtp;
    otpModule.verifyEmailOtp = async () => true;

    try {
      const authRes = await authService.verifyEmailOtpAndLogin(newEmail, otp, {
        name: 'Fresh Registered Host',
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: true
        }
      });

      assert.strictEqual(authRes.success, true);
      assert.strictEqual(authRes.isNewUser, true);
      assert.strictEqual(authRes.user.subscription, null, 'New user must NOT have a subscription assigned');

      userNewRegistered = authRes.user;

      // When querying current subscription for new registered user:
      const sub = await subscriptionService.getCurrentSubscription(userNewRegistered.id);
      assert.strictEqual(sub.status, 'NONE');
      assert.strictEqual(sub.plan, null);
      assert.strictEqual(sub.isExpired, true);

      // Attempting write action should throw SUBSCRIPTION_REQUIRED
      await assert.rejects(
        async () => {
          await subscriptionService.enforceLimit(userNewRegistered.id, 'CREATE_EVENT');
        },
        (err) => {
          assert.strictEqual(err.statusCode, 403);
          assert.strictEqual(err.code, 'SUBSCRIPTION_REQUIRED');
          return true;
        }
      );
    } finally {
      otpModule.verifyEmailOtp = origVerify;
    }
  });

  await t.test('3. Historical Free user: Preserved in read-only mode, write actions blocked', async () => {
    const sub = await subscriptionService.getCurrentSubscription(userFreeHistorical.id);
    assert.strictEqual(sub.isExpired, true, 'Historical free plan is marked expired/read-only');
    assert.strictEqual(sub.isReadOnly, true);

    // Attempting to create an event should fail with SUBSCRIPTION_REQUIRED
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userFreeHistorical.id, 'CREATE_EVENT');
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'SUBSCRIPTION_REQUIRED');
        return true;
      }
    );

    // Attempting to add contact should fail with SUBSCRIPTION_REQUIRED
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userFreeHistorical.id, 'ADD_CONTACT');
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'SUBSCRIPTION_REQUIRED');
        return true;
      }
    );
  });

  await t.test('4. Personal Plan limits: 200 contacts, 2 campaigns/mo, 0 automated WA, no reminders', async () => {
    // Contact quota: 200
    const sub = await subscriptionService.getCurrentSubscription(userPersonal.id);
    assert.strictEqual(sub.plan.maxContacts, 200);
    assert.strictEqual(sub.plan.maxCampaignsPerMonth, 2);
    assert.strictEqual(sub.plan.maxAutomatedWhatsApp, 0);

    // Export allowed
    const exportCheck = await subscriptionService.enforceLimit(userPersonal.id, 'EXPORT_CONTACTS');
    assert.strictEqual(exportCheck, true);

    // Import NOT allowed
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userPersonal.id, 'IMPORT_CONTACTS', { count: 10 });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_IMPORT_LOCKED');
        return true;
      }
    );

    // Automated WhatsApp NOT allowed (quota is 0)
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userPersonal.id, 'SEND_AUTOMATED_WHATSAPP', { count: 1 });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_WHATSAPP_AUTOMATION_LOCKED');
        return true;
      }
    );

    // Reminders NOT allowed on Personal
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userPersonal.id, 'USE_REMINDERS', { reminderType: 'BIRTHDAY' });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_REMINDERS_LOCKED');
        return true;
      }
    );

    // Shared family member NOT allowed on Personal
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userPersonal.id, 'INVITE_WORKSPACE_MEMBER');
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_FAMILY_WORKSPACE_LOCKED');
        return true;
      }
    );
  });

  await t.test('5. Family Plan limits: 500 contacts, 5 campaigns/mo, 0 automated WA, reminders allowed, 1 member only', async () => {
    const sub = await subscriptionService.getCurrentSubscription(userFamily.id);
    assert.strictEqual(sub.plan.maxContacts, 500);
    assert.strictEqual(sub.plan.maxCampaignsPerMonth, 5);
    assert.strictEqual(sub.plan.maxAutomatedWhatsApp, 0);
    assert.strictEqual(sub.plan.maxWorkspaceMembers, 1);

    // Import allowed
    const importCheck = await subscriptionService.enforceLimit(userFamily.id, 'IMPORT_CONTACTS', { count: 50 });
    assert.strictEqual(importCheck, true);

    // Reminders: Birthday, Anniversary, Festival allowed
    const birthdayCheck = await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'BIRTHDAY' });
    assert.strictEqual(birthdayCheck, true);
    const anniversaryCheck = await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'ANNIVERSARY' });
    assert.strictEqual(anniversaryCheck, true);
    const festivalCheck = await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'FESTIVAL' });
    assert.strictEqual(festivalCheck, true);

    // Custom reminder NOT allowed on Family (exclusive to Family Plus)
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'CUSTOM' });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_CUSTOM_REMINDERS_LOCKED');
        return true;
      }
    );

    // Shared workspace member NOT allowed on Family (single owner only)
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userFamily.id, 'INVITE_WORKSPACE_MEMBER');
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_FAMILY_WORKSPACE_LOCKED');
        return true;
      }
    );

    // Automated WhatsApp NOT allowed (0 quota)
    await assert.rejects(
      async () => {
        await subscriptionService.enforceLimit(userFamily.id, 'SEND_AUTOMATED_WHATSAPP', { count: 1 });
      },
      (err) => {
        assert.strictEqual(err.statusCode, 403);
        assert.strictEqual(err.code, 'FEATURE_WHATSAPP_AUTOMATION_LOCKED');
        return true;
      }
    );
  });

  await t.test('6. Family Plus Plan limits: 1,000 contacts, 8 campaigns/mo, 500 automated WA, 2 members', async () => {
    const sub = await subscriptionService.getCurrentSubscription(userFamilyPlus.id);
    assert.strictEqual(sub.plan.maxContacts, 1000);
    assert.strictEqual(sub.plan.maxCampaignsPerMonth, 8);
    assert.strictEqual(sub.plan.maxAutomatedWhatsApp, 500);
    assert.strictEqual(sub.plan.maxWorkspaceMembers, 2);

    // Automated WhatsApp allowed up to 500
    const waCheck = await subscriptionService.enforceLimit(userFamilyPlus.id, 'SEND_AUTOMATED_WHATSAPP', { count: 10 });
    assert.strictEqual(waCheck, true);

    // Custom reminders allowed
    const customRemCheck = await subscriptionService.enforceLimit(userFamilyPlus.id, 'USE_REMINDERS', { reminderType: 'CUSTOM' });
    assert.strictEqual(customRemCheck, true);

    // Custom branding allowed
    const brandingCheck = await subscriptionService.enforceLimit(userFamilyPlus.id, 'CUSTOM_BRANDING');
    assert.strictEqual(brandingCheck, true);

    // Shared family member allowed up to 2 (owner + 1 member)
    const memberCheck = await subscriptionService.enforceLimit(userFamilyPlus.id, 'INVITE_WORKSPACE_MEMBER');
    assert.strictEqual(memberCheck, true);
  });

  await t.test('7. Tenant isolation: Workspace data isolated between hosts', async () => {
    await consentService.recordConsentDecision({
      userId: userPersonal.id,
      consentType: 'CONTACT_DATA_PROCESSING',
      status: 'GRANTED',
      source: 'TEST_FIXTURE'
    });
    await consentService.recordConsentDecision({
      userId: userFamily.id,
      consentType: 'CONTACT_DATA_PROCESSING',
      status: 'GRANTED',
      source: 'TEST_FIXTURE'
    });

    // Create guest under Personal
    const g1 = await guestService.createGuest(userPersonal.id, {
      fullName: 'Personal Guest 1',
      whatsappNumber: `+9198111${String(testSuffix).slice(-5)}`
    });

    // Create guest under Family
    const g2 = await guestService.createGuest(userFamily.id, {
      fullName: 'Family Guest 1',
      whatsappNumber: `+9198222${String(testSuffix).slice(-5)}`
    });

    // Query guests for Personal
    const personalGuests = await guestService.listGuests(userPersonal.id);
    const personalIds = personalGuests.guests.map((g) => g.id);
    assert.strictEqual(personalIds.includes(g1.id), true);
    assert.strictEqual(personalIds.includes(g2.id), false, 'Family guest must NOT appear in Personal workspace');

    // Query guests for Family
    const familyGuests = await guestService.listGuests(userFamily.id);
    const familyIds = familyGuests.guests.map((g) => g.id);
    assert.strictEqual(familyIds.includes(g2.id), true);
    assert.strictEqual(familyIds.includes(g1.id), false, 'Personal guest must NOT appear in Family workspace');
  });
});
