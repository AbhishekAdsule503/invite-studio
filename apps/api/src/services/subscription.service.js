import prisma from '../database/prisma.js';

export class SubscriptionService {
  /**
   * Fetches grace period days from system settings
   * @returns {Promise<number>}
   */
  async getGracePeriodDays() {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: 'grace_period_days' }
    });
    return setting ? parseInt(setting.value, 10) || 7 : 7;
  }

  /**
   * Evaluates subscription lifecycle state strictly against billing period & status.
   * Expired, cancelled (beyond billing period), pending, trial, failed, and legacy Free
   * subscriptions NEVER retain paid feature access.
   */
  async evaluateSubscriptionState(subscription) {
    if (!subscription) return null;

    const now = new Date();
    const expiresAt = new Date(subscription.expiresAt);
    const diffMs = expiresAt.getTime() - now.getTime();
    const isPastExpiry = diffMs < 0;

    // Free, Trial, $0, inactive, or legacy plans never hold paid entitlements
    if (
      subscription.plan?.code === 'FREE' ||
      subscription.plan?.code === 'TRIAL' ||
      (subscription.plan?.priceMonthly === 0 && subscription.plan?.priceYearly === 0) ||
      subscription.plan?.isLegacy ||
      subscription.plan?.isActive === false
    ) {
      return {
        status: 'EXPIRED',
        effectiveStatus: 'UPGRADE_REQUIRED',
        isExpired: true,
        isReadOnly: true,
        inGracePeriod: false,
        graceDaysRemaining: 0,
        daysRemaining: 0,
        graceDaysTotal: 0
      };
    }

    // Explicitly expired subscription always remains blocked regardless of timestamps
    if (subscription.status === 'EXPIRED') {
      return {
        status: 'EXPIRED',
        effectiveStatus: 'EXPIRED',
        isExpired: true,
        isReadOnly: true,
        inGracePeriod: false,
        graceDaysRemaining: 0,
        daysRemaining: 0,
        graceDaysTotal: 0
      };
    }

    // Only ACTIVE or CANCELLED (while within current billing period) can hold entitlements.
    // TRIAL, PENDING, or any unverified status must not grant paid access.
    if (subscription.status !== 'ACTIVE' && subscription.status !== 'CANCELLED') {
      return {
        status: subscription.status,
        effectiveStatus: 'UPGRADE_REQUIRED',
        isExpired: true,
        isReadOnly: true,
        inGracePeriod: false,
        graceDaysRemaining: 0,
        daysRemaining: 0,
        graceDaysTotal: 0
      };
    }

    // Cancelled subscriptions retain access strictly until expiresAt, then lock immediately
    if (subscription.status === 'CANCELLED') {
      if (isPastExpiry) {
        return {
          status: 'EXPIRED',
          effectiveStatus: 'EXPIRED',
          isExpired: true,
          isReadOnly: true,
          inGracePeriod: false,
          graceDaysRemaining: 0,
          daysRemaining: 0,
          graceDaysTotal: 0
        };
      }

      const daysRemaining = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
      return {
        status: 'CANCELLED',
        effectiveStatus: 'CANCELLED',
        isExpired: false,
        isReadOnly: false,
        inGracePeriod: false,
        graceDaysRemaining: 0,
        daysRemaining,
        graceDaysTotal: 0
      };
    }

    // Active subscription past entitled billing period expires immediately (no unpaid grace leak)
    if (isPastExpiry) {
      try {
        await prisma.userSubscription.update({
          where: { id: subscription.id },
          data: { status: 'EXPIRED' }
        });
      } catch {
        // Ignore concurrent write conflicts
      }

      return {
        status: 'EXPIRED',
        effectiveStatus: 'EXPIRED',
        isExpired: true,
        isReadOnly: true,
        inGracePeriod: false,
        graceDaysRemaining: 0,
        daysRemaining: 0,
        graceDaysTotal: 0
      };
    }

    const daysRemaining = Math.ceil(diffMs / (24 * 60 * 60 * 1000));

    return {
      status: 'ACTIVE',
      effectiveStatus: 'ACTIVE',
      isExpired: false,
      isReadOnly: false,
      inGracePeriod: false,
      graceDaysRemaining: 0,
      daysRemaining,
      graceDaysTotal: 0
    };
  }

  /**
   * Resolves interval-specific quota limits from the authoritative DB plan record
   * and verified subscription billing cycle (Monthly vs Annual).
   * Never trusts frontend-submitted limits or intervals.
   */
  resolvePlanLimitsForCycle(plan, billingCycle = 'MONTHLY') {
    const cycle = String(billingCycle || 'MONTHLY').toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
    const isYearly = cycle === 'YEARLY';

    const contactLimit = isYearly
      ? (plan.maxContactsYearly || plan.maxContacts || plan.maxPermanentGuests || 200)
      : (plan.maxContacts || plan.maxPermanentGuests || 200);

    const campaignLimit = isYearly
      ? (plan.maxCampaignsPerMonthYearly || plan.maxCampaignsPerMonth || plan.maxEvents || 2)
      : (plan.maxCampaignsPerMonth || plan.maxEvents || 2);

    // Uniform 500 guests/event across all 3 core paid plans (Monthly & Annual)
    const maxGuestsPerEvent = ['PERSONAL', 'FAMILY', 'FAMILY_PLUS'].includes(plan.code)
      ? 500
      : (plan.maxGuestsPerEvent || 500);

    const whatsAppLimit = plan.maxAutomatedWhatsApp || 0;
    const memberLimit = plan.maxWorkspaceMembers || 1;

    return {
      billingCycle: cycle,
      contactLimit,
      campaignLimit,
      maxGuestsPerEvent,
      whatsAppLimit,
      memberLimit
    };
  }

  /**
   * Resolves or initializes current monthly billing period window
   * @param {Object} subscription 
   * @returns {Promise<{ start: Date, end: Date }>}
   */
  async resolveBillingPeriod(subscription, db = prisma) {
    const now = new Date();
    const existingStart = subscription.currentPeriodStartsAt ? new Date(subscription.currentPeriodStartsAt) : null;
    const existingEnd = subscription.currentPeriodEndsAt ? new Date(subscription.currentPeriodEndsAt) : null;

    if (existingStart && existingEnd && now >= existingStart && now < existingEnd) {
      return { start: existingStart, end: existingEnd };
    }

    // Compute monthly window from startsAt anchor (30-day billing cycle; applies monthly even on Annual plans)
    const anchor = new Date(subscription.startsAt || subscription.createdAt);
    const cycleMs = 30 * 24 * 60 * 60 * 1000;
    const elapsedCycles = Math.floor(Math.max(0, now.getTime() - anchor.getTime()) / cycleMs);
    const start = new Date(anchor.getTime() + elapsedCycles * cycleMs);
    const end = new Date(start.getTime() + cycleMs);

    // Save updated billing period boundaries
    try {
      await db.userSubscription.update({
        where: { id: subscription.id },
        data: {
          currentPeriodStartsAt: start,
          currentPeriodEndsAt: end
        }
      });
    } catch {
      // Ignore background write conflicts
    }

    return { start, end };
  }

  /**
   * Retrieves active subscription, quotas, and current consumption for a user/workspace
   * @param {string} userId - Workspace owner userId
   */
  async getCurrentSubscription(userId, db = prisma) {
    let subscription = await db.userSubscription.findUnique({
      where: { userId },
      include: { plan: true }
    });

    if (!subscription) {
      // User has no subscription yet. Do not auto-assign Free plan.
      const [contactsCount, campaignsCount, whatsAppCount, workspaceMembersCount] = await Promise.all([
        db.guest.count({ where: { userId } }),
        db.event.count({ where: { userId } }),
        db.automatedWhatsAppLog.count({
          where: {
            userId,
            status: { in: ['SUBMITTED', 'DELIVERED'] }
          }
        }),
        db.workspaceMember.count({
          where: {
            workspaceId: userId,
            status: { in: ['ACCEPTED', 'PENDING'] }
          }
        }).then((count) => count + 1)
      ]);

      const now = new Date();
      return {
        id: null,
        userId,
        status: 'NONE',
        effectiveStatus: 'UPGRADE_REQUIRED',
        isExpired: true,
        isReadOnly: true,
        inGracePeriod: false,
        graceDaysRemaining: 0,
        daysRemaining: 0,
        billingCycle: 'MONTHLY',
        startsAt: null,
        expiresAt: null,
        cancelledAt: null,
        billingPeriod: {
          start: now.toISOString(),
          end: now.toISOString()
        },
        plan: null,
        usage: {
          contacts: {
            used: contactsCount,
            limit: 0,
            remaining: 0,
            percentage: 100
          },
          campaigns: {
            used: campaignsCount,
            limit: 0,
            remaining: 0,
            percentage: 100
          },
          automatedWhatsApp: {
            used: whatsAppCount,
            limit: 0,
            remaining: 0,
            percentage: 100
          },
          familyMembers: {
            used: workspaceMembersCount,
            limit: 1,
            remaining: 0,
            percentage: 100
          },
          events: {
            used: campaignsCount,
            limit: 0,
            remaining: 0,
            percentage: 100
          },
          permanentGuests: {
            used: contactsCount,
            limit: 0,
            remaining: 0,
            percentage: 100
          },
          maxGuestsPerEvent: 0
        }
      };
    }

    const lifecycle = await this.evaluateSubscriptionState(subscription);
    const billingPeriod = await this.resolveBillingPeriod(subscription, db);

    const plan = subscription.plan;
    const {
      billingCycle: resolvedCycle,
      contactLimit,
      campaignLimit,
      maxGuestsPerEvent: resolvedGuestsPerEvent,
      whatsAppLimit,
      memberLimit
    } = this.resolvePlanLimitsForCycle(plan, subscription.billingCycle);

    // Calculate real database usage
    const [contactsCount, campaignsCount, whatsAppCount, workspaceMembersCount] = await Promise.all([
      // 1. Unique saved contacts in workspace
      db.guest.count({ where: { userId } }),
      // 2. Newly created campaigns in current monthly billing cycle
      db.event.count({
        where: {
          userId,
          createdAt: {
            gte: billingPeriod.start,
            lt: billingPeriod.end
          }
        }
      }),
      // 3. Automated WhatsApp messages dispatched in current monthly billing cycle
      db.automatedWhatsAppLog.count({
        where: {
          userId,
          billingPeriodStart: billingPeriod.start,
          status: { in: ['SUBMITTED', 'DELIVERED'] }
        }
      }),
      // 4. Workspace members occupying slots (owner + accepted + pending invitations)
      db.workspaceMember.count({
        where: {
          workspaceId: userId,
          status: { in: ['ACCEPTED', 'PENDING'] }
        }
      }).then((count) => count + 1)
    ]);

    let parsedFeatures = [];
    try {
      parsedFeatures = plan.features ? JSON.parse(plan.features) : [];
    } catch {
      parsedFeatures = [];
    }

    let parsedReminderTypes = [];
    try {
      parsedReminderTypes = plan.reminderTypes ? JSON.parse(plan.reminderTypes) : [];
    } catch {
      parsedReminderTypes = [];
    }

    return {
      id: subscription.id,
      userId: subscription.userId,
      status: subscription.status,
      effectiveStatus: lifecycle.effectiveStatus || lifecycle.status,
      isExpired: lifecycle.isExpired,
      isReadOnly: lifecycle.isReadOnly || false,
      inGracePeriod: lifecycle.inGracePeriod,
      graceDaysRemaining: lifecycle.graceDaysRemaining,
      daysRemaining: lifecycle.daysRemaining,
      billingCycle: resolvedCycle,
      startsAt: subscription.startsAt,
      expiresAt: subscription.expiresAt,
      cancelledAt: subscription.cancelledAt,
      billingPeriod: {
        start: billingPeriod.start.toISOString(),
        end: billingPeriod.end.toISOString()
      },
      plan: {
        id: plan.id,
        name: plan.name,
        code: plan.code,
        tier: plan.tier,
        priceMonthly: plan.priceMonthly || 0,
        priceYearly: plan.priceYearly || 0,
        currency: plan.currency,
        maxContacts: contactLimit,
        maxContactsMonthly: plan.maxContacts || plan.maxPermanentGuests || 200,
        maxContactsYearly: plan.maxContactsYearly || plan.maxContacts || 750,
        maxCampaignsPerMonth: campaignLimit,
        maxCampaignsPerMonthMonthly: plan.maxCampaignsPerMonth || plan.maxEvents || 2,
        maxCampaignsPerMonthYearly: plan.maxCampaignsPerMonthYearly || plan.maxCampaignsPerMonth || 4,
        maxAutomatedWhatsApp: whatsAppLimit,
        maxWorkspaceMembers: memberLimit,
        maxGuestsPerEvent: resolvedGuestsPerEvent,
        canExportContacts: Boolean(plan.canExportContacts),
        canImportContacts: Boolean(plan.canImportContacts),
        hasReminders: Boolean(plan.hasReminders),
        reminderTypes: parsedReminderTypes,
        canCustomBranding: Boolean(plan.canCustomBranding),
        hasPrioritySupport: Boolean(plan.hasPrioritySupport),
        hasFamilyCategorisation: Boolean(plan.hasFamilyCategorisation),
        hasAdvancedSearch: Boolean(plan.hasAdvancedSearch),
        canUploadCustomTemplates: Boolean(plan.canUploadCustomTemplates),
        canCustomInviteUpload: Boolean(plan.canCustomInviteUpload),
        isPopular: plan.isPopular,
        description: plan.description,
        features: parsedFeatures
      },
      usage: {
        contacts: {
          used: contactsCount,
          limit: contactLimit,
          remaining: Math.max(0, contactLimit - contactsCount),
          percentage: Math.min(100, Math.round((contactsCount / contactLimit) * 100))
        },
        campaigns: {
          used: campaignsCount,
          limit: campaignLimit,
          remaining: Math.max(0, campaignLimit - campaignsCount),
          percentage: Math.min(100, Math.round((campaignsCount / campaignLimit) * 100))
        },
        automatedWhatsApp: {
          used: whatsAppCount,
          limit: whatsAppLimit,
          remaining: Math.max(0, whatsAppLimit - whatsAppCount),
          percentage: whatsAppLimit > 0 ? Math.min(100, Math.round((whatsAppCount / whatsAppLimit) * 100)) : 0
        },
        familyMembers: {
          used: workspaceMembersCount,
          limit: memberLimit,
          remaining: Math.max(0, memberLimit - workspaceMembersCount),
          percentage: Math.min(100, Math.round((workspaceMembersCount / memberLimit) * 100))
        },
        // Legacy backward-compatibility aliases
        events: {
          used: campaignsCount,
          limit: campaignLimit,
          remaining: Math.max(0, campaignLimit - campaignsCount),
          percentage: Math.min(100, Math.round((campaignsCount / campaignLimit) * 100))
        },
        permanentGuests: {
          used: contactsCount,
          limit: contactLimit,
          remaining: Math.max(0, contactLimit - contactsCount),
          percentage: Math.min(100, Math.round((contactsCount / contactLimit) * 100))
        },
        maxGuestsPerEvent: resolvedGuestsPerEvent
      }
    };
  }

  /**
   * Retrieves all available active subscription plans for users
   */
  async getAvailablePlans() {
    const plans = await prisma.subscriptionPlan.findMany({
      where: {
        isActive: true,
        isLegacy: false,
        code: { in: ['PERSONAL', 'FAMILY', 'FAMILY_PLUS'] }
      },
      orderBy: [
        { displayOrder: 'asc' },
        { tier: 'asc' }
      ]
    });

    return plans.map((p) => {
      let features = [];
      try {
        features = p.features ? JSON.parse(p.features) : [];
      } catch {
        features = [];
      }
      let reminderTypes = [];
      try {
        reminderTypes = p.reminderTypes ? JSON.parse(p.reminderTypes) : [];
      } catch {
        reminderTypes = [];
      }
      const monthlyLimits = this.resolvePlanLimitsForCycle(p, 'MONTHLY');
      const yearlyLimits = this.resolvePlanLimitsForCycle(p, 'YEARLY');

      return {
        ...p,
        maxGuestsPerEvent: 500,
        maxContacts: monthlyLimits.contactLimit,
        maxContactsYearly: yearlyLimits.contactLimit,
        maxCampaignsPerMonth: monthlyLimits.campaignLimit,
        maxCampaignsPerMonthYearly: yearlyLimits.campaignLimit,
        monthlyPlanConfigured: Boolean(p.razorpayMonthlyPlanId),
        yearlyPlanConfigured: Boolean(p.razorpayYearlyPlanId),
        features,
        reminderTypes
      };
    });
  }

  /**
   * Centralized backend subscription entitlement & quota enforcement
   * @param {string} userId - Workspace owner userId
   * @param {string} action - Action being guarded
   * @param {Object} [meta] - Contextual metadata (count, reminderType, tx, etc.)
   */
  async enforceLimit(userId, action, meta = {}) {
    const db = meta.tx || prisma;
    const current = await this.getCurrentSubscription(userId, db);

    const allowedStatuses = ['ACTIVE', 'CANCELLED'];

    // If user has no active paid subscription, subscription expired, or is in read-only mode, block all write/paid actions
    if (
      !current.plan ||
      current.status === 'NONE' ||
      !allowedStatuses.includes(current.status) ||
      current.isExpired ||
      current.isReadOnly ||
      current.effectiveStatus === 'EXPIRED' ||
      current.effectiveStatus === 'UPGRADE_REQUIRED' ||
      current.plan.code === 'FREE' ||
      current.plan.code === 'TRIAL'
    ) {
      const err = new Error(
        'An active paid subscription (Personal, Family, or Family Plus) is required to perform this action. Please select a plan to activate your studio.'
      );
      err.statusCode = 403;
      err.code = 'SUBSCRIPTION_REQUIRED';
      err.upgradeRecommendation = 'PERSONAL';
      throw err;
    }

    if (action === 'REQUIRE_ACTIVE') {
      return true;
    }

    const { plan, usage } = current;

    switch (action) {
      case 'ADD_CONTACT':
      case 'ADD_PERMANENT_GUEST': {
        const additional = meta.count || 1;
        if (usage.contacts.used + additional > plan.maxContacts) {
          const rec = plan.tier <= 1 ? 'FAMILY' : 'FAMILY_PLUS';
          const err = new Error(
            `Contact limit reached (${usage.contacts.used}/${plan.maxContacts} contacts). Upgrade your plan to save more contacts.`
          );
          err.statusCode = 403;
          err.code = 'LIMIT_CONTACTS_REACHED';
          err.currentUsage = usage.contacts.used;
          err.maxUsage = plan.maxContacts;
          err.upgradeRecommendation = rec;
          throw err;
        }
        break;
      }

      case 'IMPORT_CONTACTS': {
        if (!plan.canImportContacts) {
          const err = new Error(
            'Excel contact import is available on Family and Family Plus plans. Upgrade your plan to import contacts in bulk.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_IMPORT_LOCKED';
          err.upgradeRecommendation = 'FAMILY';
          throw err;
        }
        const incomingCount = meta.count || 0;
        if (usage.contacts.used + incomingCount > plan.maxContacts) {
          const rec = plan.tier < 2 ? 'FAMILY' : 'FAMILY_PLUS';
          const err = new Error(
            `Importing ${incomingCount} contacts exceeds your saved contact limit (${usage.contacts.used}/${plan.maxContacts}). Please upgrade or reduce the file.`
          );
          err.statusCode = 403;
          err.code = 'LIMIT_CONTACTS_REACHED';
          err.currentUsage = usage.contacts.used;
          err.maxUsage = plan.maxContacts;
          err.upgradeRecommendation = rec;
          throw err;
        }
        break;
      }

      case 'EXPORT_CONTACTS': {
        if (!plan.canExportContacts) {
          const err = new Error(
            'Contact export is available on Personal, Family, and Family Plus plans. Upgrade your plan to export your address book.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_EXPORT_LOCKED';
          err.upgradeRecommendation = 'PERSONAL';
          throw err;
        }
        break;
      }

      case 'CREATE_CAMPAIGN':
      case 'CREATE_EVENT': {
        if (usage.campaigns.used >= plan.maxCampaignsPerMonth) {
          const rec = plan.tier <= 1 ? 'FAMILY' : 'FAMILY_PLUS';
          const err = new Error(
            `Monthly campaign limit reached (${usage.campaigns.used}/${plan.maxCampaignsPerMonth} campaigns this month). Upgrade your plan to launch more campaigns.`
          );
          err.statusCode = 403;
          err.code = 'LIMIT_CAMPAIGNS_REACHED';
          err.currentUsage = usage.campaigns.used;
          err.maxUsage = plan.maxCampaignsPerMonth;
          err.upgradeRecommendation = rec;
          throw err;
        }
        break;
      }

      case 'SEND_AUTOMATED_WHATSAPP': {
        if (plan.maxAutomatedWhatsApp <= 0) {
          const err = new Error(
            'Automated WhatsApp messaging is an exclusive feature of the Family Plus plan (500 messages/month). Upgrade to Family Plus to enable automated messaging.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_WHATSAPP_AUTOMATION_LOCKED';
          err.upgradeRecommendation = 'FAMILY_PLUS';
          throw err;
        }
        const count = meta.count || 1;
        if (usage.automatedWhatsApp.used + count > plan.maxAutomatedWhatsApp) {
          const err = new Error(
            `Monthly automated WhatsApp quota reached (${usage.automatedWhatsApp.used}/${plan.maxAutomatedWhatsApp} messages). Upgrade your plan for additional message quota.`
          );
          err.statusCode = 403;
          err.code = 'LIMIT_WHATSAPP_REACHED';
          err.currentUsage = usage.automatedWhatsApp.used;
          err.maxUsage = plan.maxAutomatedWhatsApp;
          err.upgradeRecommendation = 'FAMILY_PLUS';
          throw err;
        }
        break;
      }

      case 'INVITE_WORKSPACE_MEMBER': {
        if (plan.maxWorkspaceMembers <= 1) {
          const err = new Error(
            'Shared family workspace access is an exclusive feature of the Family Plus plan (up to 2 members including owner). Upgrade to Family Plus to share access.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_FAMILY_WORKSPACE_LOCKED';
          err.upgradeRecommendation = 'FAMILY_PLUS';
          throw err;
        }
        if (usage.familyMembers.used >= plan.maxWorkspaceMembers) {
          const err = new Error(
            `Workspace member limit reached (${usage.familyMembers.used}/${plan.maxWorkspaceMembers} members). Maximum 2 members allowed on Family Plus.`
          );
          err.statusCode = 403;
          err.code = 'LIMIT_WORKSPACE_MEMBERS_REACHED';
          err.currentUsage = usage.familyMembers.used;
          err.maxUsage = plan.maxWorkspaceMembers;
          err.upgradeRecommendation = null;
          throw err;
        }
        break;
      }

      case 'USE_REMINDERS': {
        if (!plan.hasReminders) {
          const err = new Error(
            'Celebration reminders (Birthday, Anniversary, and Festival) are available on Family and Family Plus plans.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_REMINDERS_LOCKED';
          err.upgradeRecommendation = 'FAMILY';
          throw err;
        }
        let allowedTypes = [];
        try {
          allowedTypes = typeof plan.reminderTypes === 'string' ? JSON.parse(plan.reminderTypes) : (plan.reminderTypes || []);
        } catch {
          allowedTypes = [];
        }
        if (meta.reminderType === 'CUSTOM' && !allowedTypes.includes('CUSTOM')) {
          const err = new Error(
            'Custom event reminders are an exclusive feature of the Family Plus plan.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_CUSTOM_REMINDERS_LOCKED';
          err.upgradeRecommendation = 'FAMILY_PLUS';
          throw err;
        }
        if (meta.reminderType && !allowedTypes.includes(meta.reminderType)) {
          const err = new Error(
            `${meta.reminderType} reminders are not included in your current plan. Upgrade to unlock this reminder type.`
          );
          err.statusCode = 403;
          err.code = 'FEATURE_REMINDERS_LOCKED';
          err.upgradeRecommendation = 'FAMILY_PLUS';
          throw err;
        }
        break;
      }

      case 'CUSTOM_BRANDING': {
        if (!plan.canCustomBranding) {
          const err = new Error(
            'Custom invitation branding and watermark removal is an exclusive feature of the Family Plus plan.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_CUSTOM_BRANDING_LOCKED';
          err.upgradeRecommendation = 'FAMILY_PLUS';
          throw err;
        }
        break;
      }

      case 'ADVANCED_SEARCH': {
        if (!plan.hasAdvancedSearch) {
          const err = new Error(
            'Advanced contact search & filtering is available on Family and Family Plus plans.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_ADVANCED_SEARCH_LOCKED';
          err.upgradeRecommendation = 'FAMILY';
          throw err;
        }
        break;
      }

      case 'FAMILY_CATEGORISATION': {
        if (!plan.hasFamilyCategorisation) {
          const err = new Error(
            'Family-wise contact categorisation is available on Family and Family Plus plans.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_FAMILY_CATEGORIES_LOCKED';
          err.upgradeRecommendation = 'FAMILY';
          throw err;
        }
        break;
      }

      case 'CUSTOM_TEMPLATE': {
        if (!plan.canUploadCustomTemplates) {
          const err = new Error(
            'Custom stationery card upload is available on Personal, Family, and Family Plus plans.'
          );
          err.statusCode = 403;
          err.code = 'FEATURE_CUSTOM_TEMPLATE_LOCKED';
          err.upgradeRecommendation = 'PERSONAL';
          throw err;
        }
        break;
      }

      case 'ADD_EVENT_GUEST': {
        const eventId = meta.eventId;
        const additional = meta.count || 1;
        if (eventId) {
          const currentCount = await db.eventGuest.count({ where: { eventId } });
          if (currentCount + additional > plan.maxGuestsPerEvent) {
            const err = new Error(
              `Guest limit per event reached (${currentCount}/${plan.maxGuestsPerEvent} maximum guests per event). Cannot add ${additional} more guest(s).`
            );
            err.statusCode = 403;
            err.code = 'LIMIT_EVENT_GUESTS_REACHED';
            err.currentUsage = currentCount;
            err.maxUsage = plan.maxGuestsPerEvent;
            throw err;
          }
        }
        break;
      }

      default:
        break;
    }

    return true;
  }

  /**
   * Direct plan switching without payment is disabled.
   * Paid plans (Personal, Family, Family Plus) may only be activated via verified Razorpay payment/webhook or Super Admin adjustment.
   */
  async switchPlan(_userId, { targetPlanId, targetPlanCode }) {
    let targetPlan = null;
    if (targetPlanId) {
      targetPlan = await prisma.subscriptionPlan.findUnique({ where: { id: targetPlanId } });
    } else if (targetPlanCode) {
      targetPlan = await prisma.subscriptionPlan.findUnique({ where: { code: targetPlanCode.toUpperCase() } });
    }

    if (!targetPlan || !targetPlan.isActive || targetPlan.isLegacy || targetPlan.code === 'FREE' || targetPlan.code === 'TRIAL') {
      const err = new Error('Requested plan is not available.');
      err.statusCode = 404;
      throw err;
    }

    const err = new Error(
      'Direct plan activation without payment is not permitted. Please complete Razorpay checkout verification to activate or change your subscription.'
    );
    err.statusCode = 403;
    err.code = 'PAYMENT_REQUIRED';
    throw err;
  }

  /**
   * Applies an authorized manual subscription override by Super Admin with audit trail
   */
  async manualAdjustSubscription({ adminId, userId, planId, status, expiresAt, reason, notes }) {
    if (!reason || reason.trim().length < 3) {
      const err = new Error('A detailed reason is mandatory for manual subscription adjustments.');
      err.statusCode = 400;
      throw err;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { subscription: { include: { plan: true } } }
    });

    if (!user) {
      const err = new Error('Target user not found.');
      err.statusCode = 404;
      throw err;
    }

    const updateData = {};
    let targetPlanId = user.subscription?.planId;

    if (planId) {
      const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
      if (!plan) {
        const err = new Error('Specified plan does not exist.');
        err.statusCode = 404;
        throw err;
      }
      updateData.planId = plan.id;
      targetPlanId = plan.id;
    }

    if (status) {
      updateData.status = status;
    }

    if (expiresAt) {
      updateData.expiresAt = new Date(expiresAt);
    }

    const updated = await prisma.userSubscription.upsert({
      where: { userId },
      create: {
        userId,
        planId: targetPlanId,
        status: status || 'ACTIVE',
        startsAt: new Date(),
        expiresAt: expiresAt ? new Date(expiresAt) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      },
      update: updateData,
      include: { plan: true }
    });

    await prisma.subscriptionHistory.create({
      data: {
        userId,
        planId: updated.planId,
        status: updated.status,
        startsAt: updated.startsAt,
        expiresAt: updated.expiresAt,
        reason: 'ADMIN_OVERRIDE',
        notes: `Admin adjustment: ${reason}${notes ? ` - ${notes}` : ''}`,
        performedBy: adminId
      }
    });

    await prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'ADMIN_SUBSCRIPTION_OVERRIDE',
        resourceType: 'UserSubscription',
        resourceId: updated.id,
        metadata: JSON.stringify({
          userId,
          reason,
          notes: notes || null,
          previousPlan: user.subscription?.plan?.code,
          newPlan: updated.plan.code,
          newStatus: updated.status,
          newExpiresAt: updated.expiresAt
        })
      }
    });

    return updated;
  }

  /**
   * Cancels user subscription without deleting data; remains active until expiresAt
   */
  async cancelSubscription(userId) {
    const sub = await prisma.userSubscription.findUnique({ where: { userId } });
    if (!sub) {
      const err = new Error('Active subscription not found.');
      err.statusCode = 404;
      throw err;
    }

    const updated = await prisma.userSubscription.update({
      where: { userId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date()
      },
      include: { plan: true }
    });

    await prisma.subscriptionHistory.create({
      data: {
        userId,
        planId: updated.planId,
        status: 'CANCELLED',
        startsAt: updated.startsAt,
        expiresAt: updated.expiresAt,
        reason: 'USER_CANCELLED',
        notes: 'User requested cancellation. Access remains valid until expiry date.',
        performedBy: 'USER'
      }
    });

    return updated;
  }

  /**
   * Retrieves full history of subscription changes and payments for a user
   */
  async getUserHistory(userId) {
    const [history, payments] = await Promise.all([
      prisma.subscriptionHistory.findMany({
        where: { userId },
        include: { plan: true },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.paymentTransaction.findMany({
        where: { userId },
        include: { plan: true },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    return { history, payments };
  }
}

export const subscriptionService = new SubscriptionService();
export default subscriptionService;
