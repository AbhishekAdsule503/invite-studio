import subscriptionService from '../services/subscription.service.js';

/**
 * Middleware: Blocks restricted actions if subscription is expired beyond grace period
 */
export async function requireActiveSubscription(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const current = await subscriptionService.getCurrentSubscription(req.user.id);
    if (
      !current.plan ||
      current.status === 'NONE' ||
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

    await subscriptionService.enforceLimit(req.user.id, 'CREATE_EVENT');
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

    const count = req.body?.rows ? req.body.rows.length : 1;
    await subscriptionService.enforceLimit(req.user.id, 'ADD_PERMANENT_GUEST', { count });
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

    await subscriptionService.enforceLimit(req.user.id, 'CUSTOM_TEMPLATE');
    next();
  } catch (error) {
    next(error);
  }
}
