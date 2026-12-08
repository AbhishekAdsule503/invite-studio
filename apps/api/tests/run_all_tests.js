import assert from 'node:assert';
import prisma from '../src/database/prisma.js';
import subscriptionService from '../src/services/subscription.service.js';
import { AuthService } from '../src/services/auth.service.js';
import guestService from '../src/services/guest.service.js';

async function main() {
  console.log('====================================================');
  console.log('A Social Toolkit - Subscription Paid Plans Test Suite');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;
  const testSuffix = Date.now();
  const authService = new AuthService();

  let userPersonal;
  let userFamily;
  let userFamilyPlus;
  let userFreeHistorical;
  let userNewRegistered;

  // Setup test users
  try {
    console.log('Setting up test users...');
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

    const [personalPlan, familyPlan, familyPlusPlan, freePlan] = await Promise.all([
      prisma.subscriptionPlan.findUnique({ where: { code: 'PERSONAL' } }),
      prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY' } }),
      prisma.subscriptionPlan.findUnique({ where: { code: 'FAMILY_PLUS' } }),
      prisma.subscriptionPlan.findUnique({ where: { code: 'FREE' } })
    ]);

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
    console.log('✔ Test users successfully created.\n');
  } catch (err) {
    console.error('Setup failed:', err);
    process.exit(1);
  }

  // TEST 1
  try {
    process.stdout.write('Test 1: Catalog API returns exactly 3 paid plans (Free removed)... ');
    const plans = await subscriptionService.getAvailablePlans();
    assert.strictEqual(plans.length, 3);
    const codes = plans.map(p => p.code);
    assert.deepStrictEqual(codes, ['PERSONAL', 'FAMILY', 'FAMILY_PLUS']);
    assert.strictEqual(codes.includes('FREE'), false);
    assert.strictEqual(codes.includes('TRIAL'), false);

    const personal = plans.find(p => p.code === 'PERSONAL');
    assert.strictEqual(personal.priceMonthly, 9900);
    assert.strictEqual(personal.maxContacts, 200);
    assert.strictEqual(personal.maxCampaignsPerMonth, 2);
    assert.strictEqual(personal.maxAutomatedWhatsApp, 0);
    assert.strictEqual(personal.maxWorkspaceMembers, 1);
    assert.strictEqual(personal.hasReminders, false);

    const family = plans.find(p => p.code === 'FAMILY');
    assert.strictEqual(family.priceMonthly, 19900);
    assert.strictEqual(family.maxContacts, 500);
    assert.strictEqual(family.maxCampaignsPerMonth, 5);
    assert.strictEqual(family.maxAutomatedWhatsApp, 0);
    assert.strictEqual(family.maxWorkspaceMembers, 1);
    assert.strictEqual(family.hasReminders, true);

    const familyPlus = plans.find(p => p.code === 'FAMILY_PLUS');
    assert.strictEqual(familyPlus.priceMonthly, 39900);
    assert.strictEqual(familyPlus.maxContacts, 1000);
    assert.strictEqual(familyPlus.maxCampaignsPerMonth, 8);
    assert.strictEqual(familyPlus.maxAutomatedWhatsApp, 500);
    assert.strictEqual(familyPlus.maxWorkspaceMembers, 2);
    assert.strictEqual(familyPlus.hasReminders, true);
    assert.strictEqual(familyPlus.canCustomBranding, true);
    assert.strictEqual(familyPlus.hasPrioritySupport, true);

    console.log('PASSED');
    passed++;
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // TEST 2
  try {
    process.stdout.write('Test 2: New user registration has no automatic Free/Trial plan... ');
    const newEmail = `fresh_reg_${testSuffix}@example.com`;
    const otpModule = (await import('../src/services/otp.service.js')).default;
    const origVerify = otpModule.verifyEmailOtp;
    otpModule.verifyEmailOtp = async () => true;

    try {
      const authRes = await authService.verifyEmailOtpAndLogin(newEmail, '987654', {
        name: 'Fresh Registered Host',
        consents: {
          privacyPolicyAccepted: true,
          termsAccepted: true,
          contactConsentGranted: true
        }
      });
      assert.strictEqual(authRes.success, true);
      assert.strictEqual(authRes.isNewUser, true);
      assert.strictEqual(authRes.user.subscription, null);
      userNewRegistered = authRes.user;

      const sub = await subscriptionService.getCurrentSubscription(userNewRegistered.id);
      assert.strictEqual(sub.status, 'NONE');
      assert.strictEqual(sub.plan, null);
      assert.strictEqual(sub.isExpired, true);

      let blocked = false;
      try {
        await subscriptionService.enforceLimit(userNewRegistered.id, 'CREATE_EVENT');
      } catch (err) {
        if (err.statusCode === 403 && err.code === 'SUBSCRIPTION_REQUIRED') {
          blocked = true;
        }
      }
      assert.strictEqual(blocked, true);

      console.log('PASSED');
      passed++;
    } finally {
      otpModule.verifyEmailOtp = origVerify;
    }
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // TEST 3
  try {
    process.stdout.write('Test 3: Historical Free user preserved in read-only mode... ');
    const sub = await subscriptionService.getCurrentSubscription(userFreeHistorical.id);
    assert.strictEqual(sub.isExpired, true);
    assert.strictEqual(sub.isReadOnly, true);

    let eventBlocked = false;
    try {
      await subscriptionService.enforceLimit(userFreeHistorical.id, 'CREATE_EVENT');
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'SUBSCRIPTION_REQUIRED') eventBlocked = true;
    }
    assert.strictEqual(eventBlocked, true);

    let contactBlocked = false;
    try {
      await subscriptionService.enforceLimit(userFreeHistorical.id, 'ADD_CONTACT');
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'SUBSCRIPTION_REQUIRED') contactBlocked = true;
    }
    assert.strictEqual(contactBlocked, true);

    console.log('PASSED');
    passed++;
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // TEST 4
  try {
    process.stdout.write('Test 4: Personal Plan entitlements & restrictions... ');
    const sub = await subscriptionService.getCurrentSubscription(userPersonal.id);
    assert.strictEqual(sub.plan.maxContacts, 200);
    assert.strictEqual(sub.plan.maxCampaignsPerMonth, 2);
    assert.strictEqual(sub.plan.maxAutomatedWhatsApp, 0);

    const exportAllowed = await subscriptionService.enforceLimit(userPersonal.id, 'EXPORT_CONTACTS');
    assert.strictEqual(exportAllowed, true);

    let importBlocked = false;
    try {
      await subscriptionService.enforceLimit(userPersonal.id, 'IMPORT_CONTACTS', { count: 5 });
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_IMPORT_LOCKED') importBlocked = true;
    }
    assert.strictEqual(importBlocked, true);

    let waBlocked = false;
    try {
      await subscriptionService.enforceLimit(userPersonal.id, 'SEND_AUTOMATED_WHATSAPP', { count: 1 });
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_WHATSAPP_AUTOMATION_LOCKED') waBlocked = true;
    }
    assert.strictEqual(waBlocked, true);

    let reminderBlocked = false;
    try {
      await subscriptionService.enforceLimit(userPersonal.id, 'USE_REMINDERS', { reminderType: 'BIRTHDAY' });
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_REMINDERS_LOCKED') reminderBlocked = true;
    }
    assert.strictEqual(reminderBlocked, true);

    let memberBlocked = false;
    try {
      await subscriptionService.enforceLimit(userPersonal.id, 'INVITE_WORKSPACE_MEMBER');
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_FAMILY_WORKSPACE_LOCKED') memberBlocked = true;
    }
    assert.strictEqual(memberBlocked, true);

    console.log('PASSED');
    passed++;
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // TEST 5
  try {
    process.stdout.write('Test 5: Family Plan entitlements & restrictions... ');
    const sub = await subscriptionService.getCurrentSubscription(userFamily.id);
    assert.strictEqual(sub.plan.maxContacts, 500);
    assert.strictEqual(sub.plan.maxCampaignsPerMonth, 5);
    assert.strictEqual(sub.plan.maxAutomatedWhatsApp, 0);
    assert.strictEqual(sub.plan.maxWorkspaceMembers, 1);

    const importAllowed = await subscriptionService.enforceLimit(userFamily.id, 'IMPORT_CONTACTS', { count: 20 });
    assert.strictEqual(importAllowed, true);

    const birthdayAllowed = await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'BIRTHDAY' });
    assert.strictEqual(birthdayAllowed, true);

    const anniversaryAllowed = await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'ANNIVERSARY' });
    assert.strictEqual(anniversaryAllowed, true);

    const festivalAllowed = await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'FESTIVAL' });
    assert.strictEqual(festivalAllowed, true);

    let customReminderBlocked = false;
    try {
      await subscriptionService.enforceLimit(userFamily.id, 'USE_REMINDERS', { reminderType: 'CUSTOM' });
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_CUSTOM_REMINDERS_LOCKED') customReminderBlocked = true;
    }
    assert.strictEqual(customReminderBlocked, true);

    let familyMemberBlocked = false;
    try {
      await subscriptionService.enforceLimit(userFamily.id, 'INVITE_WORKSPACE_MEMBER');
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_FAMILY_WORKSPACE_LOCKED') familyMemberBlocked = true;
    }
    assert.strictEqual(familyMemberBlocked, true);

    let familyWaBlocked = false;
    try {
      await subscriptionService.enforceLimit(userFamily.id, 'SEND_AUTOMATED_WHATSAPP', { count: 1 });
    } catch (err) {
      if (err.statusCode === 403 && err.code === 'FEATURE_WHATSAPP_AUTOMATION_LOCKED') familyWaBlocked = true;
    }
    assert.strictEqual(familyWaBlocked, true);

    console.log('PASSED');
    passed++;
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // TEST 6
  try {
    process.stdout.write('Test 6: Family Plus Plan entitlements & 2-member access... ');
    const sub = await subscriptionService.getCurrentSubscription(userFamilyPlus.id);
    assert.strictEqual(sub.plan.maxContacts, 1000);
    assert.strictEqual(sub.plan.maxCampaignsPerMonth, 8);
    assert.strictEqual(sub.plan.maxAutomatedWhatsApp, 500);
    assert.strictEqual(sub.plan.maxWorkspaceMembers, 2);

    const waAllowed = await subscriptionService.enforceLimit(userFamilyPlus.id, 'SEND_AUTOMATED_WHATSAPP', { count: 5 });
    assert.strictEqual(waAllowed, true);

    const customRemAllowed = await subscriptionService.enforceLimit(userFamilyPlus.id, 'USE_REMINDERS', { reminderType: 'CUSTOM' });
    assert.strictEqual(customRemAllowed, true);

    const brandingAllowed = await subscriptionService.enforceLimit(userFamilyPlus.id, 'CUSTOM_BRANDING');
    assert.strictEqual(brandingAllowed, true);

    const memberAllowed = await subscriptionService.enforceLimit(userFamilyPlus.id, 'INVITE_WORKSPACE_MEMBER');
    assert.strictEqual(memberAllowed, true);

    console.log('PASSED');
    passed++;
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // TEST 7
  try {
    process.stdout.write('Test 7: Tenant isolation between workspaces... ');
    const g1 = await guestService.createGuest(userPersonal.id, {
      fullName: 'Personal Guest 1',
      whatsappNumber: `+9198111${String(testSuffix).slice(-5)}`
    });

    const g2 = await guestService.createGuest(userFamily.id, {
      fullName: 'Family Guest 1',
      whatsappNumber: `+9198222${String(testSuffix).slice(-5)}`
    });

    const personalGuests = await guestService.listGuests(userPersonal.id);
    const personalIds = personalGuests.guests.map(g => g.id);
    assert.strictEqual(personalIds.includes(g1.id), true);
    assert.strictEqual(personalIds.includes(g2.id), false);

    const familyGuests = await guestService.listGuests(userFamily.id);
    const familyIds = familyGuests.guests.map(g => g.id);
    assert.strictEqual(familyIds.includes(g2.id), true);
    assert.strictEqual(familyIds.includes(g1.id), false);

    console.log('PASSED');
    passed++;
  } catch (err) {
    console.log('FAILED:', err.message);
    failed++;
  }

  // CLEANUP
  try {
    console.log('\nCleaning up test data...');
    const userIds = [
      userPersonal?.id,
      userFamily?.id,
      userFamilyPlus?.id,
      userFreeHistorical?.id,
      userNewRegistered?.id
    ].filter(Boolean);

    if (userIds.length > 0) {
      await prisma.workspaceMember.deleteMany({ where: { workspaceId: { in: userIds } } });
      await prisma.eventGuest.deleteMany({ where: { event: { userId: { in: userIds } } } });
      await prisma.invitation.deleteMany({ where: { event: { userId: { in: userIds } } } });
      await prisma.event.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.guest.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.subscriptionHistory.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.paymentTransaction.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.userSubscription.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    console.log('✔ Cleanup complete.');
  } catch {
    // Ignore cleanup errors
  }

  console.log('\n====================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('====================================================');

  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Test suite execution error:', err);
  process.exit(1);
});
