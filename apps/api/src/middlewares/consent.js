import * as consentService from '../services/consent.service.js';

/**
 * Middleware enforcing explicit, active CONTACT_DATA_PROCESSING consent
 * before any route reads, imports, uploads, parses, exports, updates,
 * or schedules processing on guest/contact records.
 */
export async function requireContactConsent(req, res, next) {
  try {
    const tenantId = req.tenantId || req.user?.id || req.user?.userId;
    if (!tenantId) {
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Authentication required'
      });
    }

    const consent = await consentService.requireContactConsent(tenantId);
    req.contactConsent = consent;
    return next();
  } catch (error) {
    return next(error);
  }
}
