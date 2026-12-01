import subscriptionService from '../services/subscription.service.js';

/**
 * Middleware: Blocks restricted actions unless tenant holds an active paid subscription
 */
export async function requireActiveSubscription(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const effectiveUserId = req.tenantId || req.user.id;
    const current = await subscriptionService.getCurrentSubscription(effectiveUserId);
    const allowedStatuses = ['ACTIVE', 'CANCELLED'];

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
      return res.status(403).json({
        success: false,
        code: 'SUBSCRIPTION_REQUIRED',
        error: 'An active paid subscription (Personal, Family, or Family Plus) is required to perform this action. Please select a plan to activate your studio.',
        expiresAt: current.expiresAt,
        upgradeRecommendation: 'PERSONAL'
      });
    }

    req.currentSubscription = current;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware: Enforces that the user has not exceeded their plan's maximum events
 */
export async function enforceEventLimit(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const effectiveUserId = req.tenantId || req.user.id;
    await subscriptionService.enforceLimit(effectiveUserId, 'CREATE_EVENT');
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware: Enforces permanent guest limit on address book additions
 */
export async function enforcePermanentGuestLimit(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const effectiveUserId = req.tenantId || req.user.id;
    const count = req.body?.rows ? req.body.rows.length : 1;
    await subscriptionService.enforceLimit(effectiveUserId, 'ADD_PERMANENT_GUEST', { count });
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware: Enforces custom template upload permission
 */
export async function enforceCustomTemplatePermission(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const effectiveUserId = req.tenantId || req.user.id;
    await subscriptionService.enforceLimit(effectiveUserId, 'CUSTOM_TEMPLATE');
    next();
  } catch (error) {
    next(error);
  }
}
