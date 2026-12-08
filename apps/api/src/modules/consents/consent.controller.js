import * as consentService from '../../services/consent.service.js';

function getRequestContext(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const ipAddress =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  const userAgent = req.headers['user-agent'] || null;
  return { ipAddress, userAgent };
}

export async function getVersions(req, res, next) {
  try {
    const metadata = consentService.getPublicConsentMetadata();
    res.json({ success: true, ...metadata });
  } catch (error) {
    next(error);
  }
}

function resolveActorId(req) {
  return req.user?.id || req.user?.userId;
}

function resolveTenantId(req) {
  return req.tenantId || resolveActorId(req);
}

export async function getMyConsents(req, res, next) {
  try {
    const userId = resolveTenantId(req);
    const state = await consentService.getUserConsentState(userId);
    res.json({ success: true, ...state });
  } catch (error) {
    next(error);
  }
}

export async function grantConsent(req, res, next) {
  try {
    const userId = resolveTenantId(req);
    const { consentType, source, purpose } = req.body;
    const { ipAddress, userAgent } = getRequestContext(req);

    const record = await consentService.recordConsentDecision({
      userId,
      consentType,
      status: 'GRANTED',
      source,
      purpose,
      ipAddress,
      userAgent
    });

    const state = await consentService.getUserConsentState(userId);
    res.json({
      success: true,
      message: 'Consent preference saved.',
      consent: record,
      ...state
    });
  } catch (error) {
    next(error);
  }
}

export async function withdrawConsent(req, res, next) {
  try {
    const userId = resolveTenantId(req);
    const { consentType, source, reason } = req.body;
    const { ipAddress, userAgent } = getRequestContext(req);

    const record = await consentService.recordConsentDecision({
      userId,
      consentType,
      status: 'WITHDRAWN',
      source,
      ipAddress,
      userAgent,
      metadata: reason ? { reason } : undefined
    });

    const state = await consentService.getUserConsentState(userId);
    res.json({
      success: true,
      message: 'Consent withdrawn successfully.',
      consent: record,
      ...state
    });
  } catch (error) {
    next(error);
  }
}

export async function confirmHostDeclaration(req, res, next) {
  try {
    const userId = resolveTenantId(req);
    const { source = 'IMPORT_MODAL', guestCount } = req.body || {};
    const { ipAddress, userAgent } = getRequestContext(req);

    const record = await consentService.requireHostGuestDeclaration({
      userId,
      hostDeclarationAccepted: true,
      source,
      ipAddress,
      userAgent,
      metadata: guestCount ? { guestCount } : undefined
    });

    const state = await consentService.getUserConsentState(userId);
    res.json({
      success: true,
      message: 'Host declaration recorded.',
      declaration: record,
      ...state
    });
  } catch (error) {
    next(error);
  }
}

export async function submitDeletionRequest(req, res, next) {
  try {
    const userId = resolveActorId(req);
    const { scope, notes } = req.body;
    const { ipAddress, userAgent } = getRequestContext(req);

    const ticket = await consentService.createDataDeletionRequest({
      userId,
      scope,
      notes,
      ipAddress,
      userAgent
    });

    const state = await consentService.getUserConsentState(userId);
    res.status(201).json({
      success: true,
      message: 'Your data deletion request has been submitted.',
      ticketId: ticket.id,
      ...state
    });
  } catch (error) {
    next(error);
  }
}
