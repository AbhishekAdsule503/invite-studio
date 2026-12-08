   import prisma from '../src/database/prisma.js';

async function updateSubscriptionPlans() {
  console.log('--- Starting Subscription Plans Update ---');

  // 1. Deactivate FREE and TRIAL plans safely (archive, do not delete)
  const deactivatedFree = await prisma.subscriptionPlan.updateMany({
    where: { code: { in: ['FREE', 'TRIAL'] } },
    data: {
      isActive: false,
      isLegacy: true
    }
  });
  console.log(`Deactivated ${deactivatedFree.count} Free/Trial plans.`);

  // 2. Deactivate any other legacy or test plans
  const deactivatedLegacy = await prisma.subscriptionPlan.updateMany({
    where: {
      code: {
        notIn: ['PERSONAL', 'FAMILY', 'FAMILY_PLUS', 'FREE', 'TRIAL']
      }
    },
    data: {
      isActive: false,
      isLegacy: true
    }
  });
  console.log(`Deactivated ${deactivatedLegacy.count} other legacy/test plans.`);

  // 3. Update or Upsert PERSONAL Plan (₹99/month)
  const personalFeatures = [
    'Up to 200 saved contacts',
    '2 invitation campaigns per month',
    '10 premium templates',
    'Personalized invitation creation',
    'Contact groups & relationship labels',
    'Manual WhatsApp sharing',
    'Contact export',
    '0 automated WhatsApp messages'
  ];

  const personal = await prisma.subscriptionPlan.upsert({
    where: { code: 'PERSONAL' },
    update: {
      name: 'Personal',
      description: 'Ideal for intimate personal functions, single celebrations, and private guest lists.',
      features: JSON.stringify(personalFeatures),
      priceMonthly: 9900, // ₹99 in paise
      priceYearly: 99900, // ₹999 in paise
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxEvents: 2,
      maxCampaignsPerMonth: 2,
      maxCampaignsPerMonthYearly: 4,
      maxGuestsPerEvent: 500,
      maxPermanentGuests: 200,
      maxContacts: 200,
      maxContactsYearly: 750,
      maxAutomatedWhatsApp: 0,
      maxWorkspaceMembers: 1,
      canExportContacts: true,
      canImportContacts: false,
      hasReminders: false,
      reminderTypes: JSON.stringify([]),
      canCustomBranding: false,
      hasPrioritySupport: false,
      hasFamilyCategorisation: false,
      hasAdvancedSearch: false,
      canUploadCustomTemplates: true,
      canCustomInviteUpload: true,
      tier: 1,
      displayOrder: 1,
      isPopular: true,
      isActive: true,
      isLegacy: false
    },
    create: {
      name: 'Personal',
      code: 'PERSONAL',
      description: 'Ideal for intimate personal functions, single celebrations, and private guest lists.',
      features: JSON.stringify(personalFeatures),
      priceMonthly: 9900,
      priceYearly: 99900,
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxEvents: 2,
      maxCampaignsPerMonth: 2,
      maxCampaignsPerMonthYearly: 4,
      maxGuestsPerEvent: 500,
      maxPermanentGuests: 200,
      maxContacts: 200,
      maxContactsYearly: 750,
      maxAutomatedWhatsApp: 0,
      maxWorkspaceMembers: 1,
      canExportContacts: true,
      canImportContacts: false,
      hasReminders: false,
      reminderTypes: JSON.stringify([]),
      canCustomBranding: false,
      hasPrioritySupport: false,
      hasFamilyCategorisation: false,
      hasAdvancedSearch: false,
      canUploadCustomTemplates: true,
      canCustomInviteUpload: true,
      tier: 1,
      displayOrder: 1,
      isPopular: true,
      isActive: true,
      isLegacy: false
    }
  });
  console.log(`Updated PERSONAL plan: ID=${personal.id}, PriceMonthly=₹${personal.priceMonthly / 100}, Contacts=${personal.maxContacts}, Campaigns=${personal.maxCampaignsPerMonth}`);

  // 4. Update or Upsert FAMILY Plan (₹199/month)
  const familyFeatures = [
    'Up to 500 saved contacts',
    '5 invitation campaigns per month',
    'All Personal & premium templates',
    'Family-wise contact categorisation',
    'Birthday, anniversary & festival reminders',
    'Advanced contact search & filtering',
    'Contact import & export',
    'Manual WhatsApp sharing',
    '0 automated WhatsApp messages'
  ];

  const family = await prisma.subscriptionPlan.upsert({
    where: { code: 'FAMILY' },
    update: {
      name: 'Family',
      description: 'Tailored for joint households, weddings, anniversaries, and multi-occasion hosts.',
      features: JSON.stringify(familyFeatures),
      priceMonthly: 19900, // ₹199 in paise
      priceYearly: 199900, // ₹1,999 in paise
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxEvents: 5,
      maxCampaignsPerMonth: 5,
      maxCampaignsPerMonthYearly: 10,
      maxGuestsPerEvent: 500,
      maxPermanentGuests: 500,
      maxContacts: 500,
      maxContactsYearly: 1500,
      maxAutomatedWhatsApp: 0,
      maxWorkspaceMembers: 1, // Single owner only
      canExportContacts: true,
      canImportContacts: true,
      hasReminders: true,
      reminderTypes: JSON.stringify(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL']),
      canCustomBranding: false,
      hasPrioritySupport: false,
      hasFamilyCategorisation: true,
      hasAdvancedSearch: true,
      canUploadCustomTemplates: true,
      canCustomInviteUpload: true,
      tier: 2,
      displayOrder: 2,
      isPopular: false,
      isActive: true,
      isLegacy: false
    },
    create: {
      name: 'Family',
      code: 'FAMILY',
      description: 'Tailored for joint households, weddings, anniversaries, and multi-occasion hosts.',
      features: JSON.stringify(familyFeatures),
      priceMonthly: 19900,
      priceYearly: 199900,
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxEvents: 5,
      maxCampaignsPerMonth: 5,
      maxCampaignsPerMonthYearly: 10,
      maxGuestsPerEvent: 500,
      maxPermanentGuests: 500,
      maxContacts: 500,
      maxContactsYearly: 1500,
      maxAutomatedWhatsApp: 0,
      maxWorkspaceMembers: 1,
      canExportContacts: true,
      canImportContacts: true,
      hasReminders: true,
      reminderTypes: JSON.stringify(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL']),
      canCustomBranding: false,
      hasPrioritySupport: false,
      hasFamilyCategorisation: true,
      hasAdvancedSearch: true,
      canUploadCustomTemplates: true,
      canCustomInviteUpload: true,
      tier: 2,
      displayOrder: 2,
      isPopular: false,
      isActive: true,
      isLegacy: false
    }
  });
  console.log(`Updated FAMILY plan: ID=${family.id}, PriceMonthly=₹${family.priceMonthly / 100}, Contacts=${family.maxContacts}, Campaigns=${family.maxCampaignsPerMonth}, Reminders=${family.hasReminders}, Members=${family.maxWorkspaceMembers}`);

  // 5. Update or Upsert FAMILY_PLUS Plan (₹399/month)
  const familyPlusFeatures = [
    'Up to 1,000 saved contacts',
    '8 invitation campaigns per month',
    'All templates & exclusive designs',
    'Advanced contact segmentation',
    'Shared family access (max 2 members)',
    'Advanced event management',
    'Custom invitation branding',
    '500 automated WhatsApp messages / month',
    'Advanced reminders & search',
    'Priority concierge support'
  ];

  const familyPlus = await prisma.subscriptionPlan.upsert({
    where: { code: 'FAMILY_PLUS' },
    update: {
      name: 'Family Plus',
      description: 'The complete luxury suite for high-volume celebration hosts and multi-generation families.',
      features: JSON.stringify(familyPlusFeatures),
      priceMonthly: 39900, // ₹399 in paise
      priceYearly: 399900, // ₹3,999 in paise
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxEvents: 8,
      maxCampaignsPerMonth: 8,
      maxCampaignsPerMonthYearly: 16,
      maxGuestsPerEvent: 500,
      maxPermanentGuests: 1000,
      maxContacts: 1000,
      maxContactsYearly: 3000,
      maxAutomatedWhatsApp: 500,
      maxWorkspaceMembers: 2, // Maximum 2 members including the owner
      canExportContacts: true,
      canImportContacts: true,
      hasReminders: true,
      reminderTypes: JSON.stringify(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'CUSTOM']),
      canCustomBranding: true,
      hasPrioritySupport: true,
      hasFamilyCategorisation: true,
      hasAdvancedSearch: true,
      canUploadCustomTemplates: true,
      canCustomInviteUpload: true,
      tier: 3,
      displayOrder: 3,
      isPopular: false,
      isActive: true,
      isLegacy: false
    },
    create: {
      name: 'Family Plus',
      code: 'FAMILY_PLUS',
      description: 'The complete luxury suite for high-volume celebration hosts and multi-generation families.',
      features: JSON.stringify(familyPlusFeatures),
      priceMonthly: 39900,
      priceYearly: 399900,
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxEvents: 8,
      maxCampaignsPerMonth: 8,
      maxCampaignsPerMonthYearly: 16,
      maxGuestsPerEvent: 500,
      maxPermanentGuests: 1000,
      maxContacts: 1000,
      maxContactsYearly: 3000,
      maxAutomatedWhatsApp: 500,
      maxWorkspaceMembers: 2,
      canExportContacts: true,
      canImportContacts: true,
      hasReminders: true,
      reminderTypes: JSON.stringify(['BIRTHDAY', 'ANNIVERSARY', 'FESTIVAL', 'CUSTOM']),
      canCustomBranding: true,
      hasPrioritySupport: true,
      hasFamilyCategorisation: true,
      hasAdvancedSearch: true,
      canUploadCustomTemplates: true,
      canCustomInviteUpload: true,
      tier: 3,
      displayOrder: 3,
      isPopular: false,
      isActive: true,
      isLegacy: false
    }
  });
  console.log(`Updated FAMILY_PLUS plan: ID=${familyPlus.id}, PriceMonthly=₹${familyPlus.priceMonthly / 100}, Contacts=${familyPlus.maxContacts}, Campaigns=${familyPlus.maxCampaignsPerMonth}, WhatsApp=${familyPlus.maxAutomatedWhatsApp}, Members=${familyPlus.maxWorkspaceMembers}`);

  // Verification query
  const activePlans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true, isLegacy: false },
    orderBy: { displayOrder: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      priceMonthly: true,
      priceYearly: true,
      maxContacts: true,
      maxCampaignsPerMonth: true,
      maxAutomatedWhatsApp: true,
      maxWorkspaceMembers: true,
      hasReminders: true,
      reminderTypes: true,
      canExportContacts: true,
      canImportContacts: true,
      canCustomBranding: true,
      hasPrioritySupport: true
    }
  });

  console.log('--- Active Non-Legacy Plans ---');
  console.log(JSON.stringify(activePlans, null, 2));

  await prisma.$disconnect();
  console.log('--- Subscription Plans Update Complete ---');
}

updateSubscriptionPlans().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
