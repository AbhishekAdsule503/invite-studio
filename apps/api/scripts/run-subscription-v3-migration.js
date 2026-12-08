import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../src/database/prisma.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function main() {
  console.log('--- Running Safe Additive Subscription Catalog & Interval Migration ---');

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "SubscriptionPlan"
      ADD COLUMN IF NOT EXISTS "maxContactsYearly" INTEGER NOT NULL DEFAULT 750,
      ADD COLUMN IF NOT EXISTS "maxCampaignsPerMonthYearly" INTEGER NOT NULL DEFAULT 4;
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "SubscriptionPlan"
      ALTER COLUMN "maxGuestsPerEvent" SET DEFAULT 500;
  `);

  // Ensure Free, Trial, and any legacy/non-core plans remain archived (never deleted)
  await prisma.subscriptionPlan.updateMany({
    where: {
      code: { notIn: ['PERSONAL', 'FAMILY', 'FAMILY_PLUS'] }
    },
    data: {
      isActive: false,
      isLegacy: true
    }
  });

  // 1. PERSONAL Plan
  const personalFeatures = [
    'Up to 200 contacts (Monthly) / 750 contacts (Annual)',
    '2 campaigns/month (Monthly) / 4 campaigns/month (Annual)',
    'Up to 500 guests per event',
    '10 premium invitation templates',
    'Personalized invitation creation',
    'Contact groups & relationship labels',
    'Manual WhatsApp invitation sharing',
    'Contact export'
  ];

  await prisma.subscriptionPlan.upsert({
    where: { code: 'PERSONAL' },
    update: {
      name: 'Personal',
      description: 'Ideal for intimate personal functions, single celebrations, and private guest lists.',
      features: JSON.stringify(personalFeatures),
      priceMonthly: 9900,
      priceYearly: 99900,
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxContacts: 200,
      maxPermanentGuests: 200,
      maxContactsYearly: 750,
      maxCampaignsPerMonth: 2,
      maxEvents: 2,
      maxCampaignsPerMonthYearly: 4,
      maxGuestsPerEvent: 500,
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
      maxContacts: 200,
      maxPermanentGuests: 200,
      maxContactsYearly: 750,
      maxCampaignsPerMonth: 2,
      maxEvents: 2,
      maxCampaignsPerMonthYearly: 4,
      maxGuestsPerEvent: 500,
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

  // 2. FAMILY Plan
  const familyFeatures = [
    'Up to 500 contacts (Monthly) / 1,500 contacts (Annual)',
    '5 campaigns/month (Monthly) / 10 campaigns/month (Annual)',
    'Up to 500 guests per event',
    'All Personal & included premium templates',
    'Family-wise contact categorisation',
    'Birthday, anniversary & festival reminders',
    'Advanced contact search & filtering',
    'Contact import & export',
    'Manual WhatsApp invitation sharing'
  ];

  await prisma.subscriptionPlan.upsert({
    where: { code: 'FAMILY' },
    update: {
      name: 'Family',
      description: 'Tailored for joint households, weddings, anniversaries, and multi-occasion hosts.',
      features: JSON.stringify(familyFeatures),
      priceMonthly: 19900,
      priceYearly: 199900,
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxContacts: 500,
      maxPermanentGuests: 500,
      maxContactsYearly: 1500,
      maxCampaignsPerMonth: 5,
      maxEvents: 5,
      maxCampaignsPerMonthYearly: 10,
      maxGuestsPerEvent: 500,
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
      maxContacts: 500,
      maxPermanentGuests: 500,
      maxContactsYearly: 1500,
      maxCampaignsPerMonth: 5,
      maxEvents: 5,
      maxCampaignsPerMonthYearly: 10,
      maxGuestsPerEvent: 500,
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

  // 3. FAMILY PLUS Plan
  const familyPlusFeatures = [
    'Up to 1,000 contacts (Monthly) / 3,000 contacts (Annual)',
    '8 campaigns/month (Monthly) / 16 campaigns/month (Annual)',
    'Up to 500 guests per event',
    'All templates & exclusive designs',
    'Advanced contact segmentation',
    'Shared family access (max 2 members including owner)',
    'Advanced event management',
    'Custom invitation branding',
    '500 automated WhatsApp messages / month',
    'Advanced reminders & search',
    'Priority support'
  ];

  await prisma.subscriptionPlan.upsert({
    where: { code: 'FAMILY_PLUS' },
    update: {
      name: 'Family Plus',
      description: 'The complete luxury suite for high-volume celebration hosts and multi-generation families.',
      features: JSON.stringify(familyPlusFeatures),
      priceMonthly: 39900,
      priceYearly: 399900,
      currency: 'INR',
      hasMonthlyBilling: true,
      hasYearlyBilling: true,
      maxContacts: 1000,
      maxPermanentGuests: 1000,
      maxContactsYearly: 3000,
      maxCampaignsPerMonth: 8,
      maxEvents: 8,
      maxCampaignsPerMonthYearly: 16,
      maxGuestsPerEvent: 500,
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
      maxContacts: 1000,
      maxPermanentGuests: 1000,
      maxContactsYearly: 3000,
      maxCampaignsPerMonth: 8,
      maxEvents: 8,
      maxCampaignsPerMonthYearly: 16,
      maxGuestsPerEvent: 500,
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

  const activePlans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true, isLegacy: false },
    orderBy: { displayOrder: 'asc' },
    select: {
      code: true,
      name: true,
      priceMonthly: true,
      priceYearly: true,
      maxContacts: true,
      maxContactsYearly: true,
      maxCampaignsPerMonth: true,
      maxCampaignsPerMonthYearly: true,
      maxGuestsPerEvent: true,
      maxAutomatedWhatsApp: true,
      maxWorkspaceMembers: true
    }
  });

  console.log('Active Paid Plans:', JSON.stringify(activePlans, null, 2));
}

main()
  .catch((err) => {
    console.error('Subscription migration failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
