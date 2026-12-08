import prisma from '../database/prisma.js';
import { config } from '../config/env.js';
import {
  ConsentType,
  ConsentStatus,
  CONSENT_TEXTS
} from '@smart-invitation/shared';

const DEFAULT_PURPOSES = {
  [ConsentType.PRIVACY_POLICY]: 'Acceptance of A Social Toolkit Privacy Policy governing account and platform data handling.',
  [ConsentType.TERMS_AND_CONDITIONS]: 'Acceptance of A Social Toolkit Terms & Conditions governing host platform usage.',
  [ConsentType.CONTACT_DATA_PROCESSING]: 'Explicit host authorization to import, store, read, and process event guest contacts solely for invitations and RSVP coordination.',
  [ConsentType.PROMOTIONAL_COMMUNICATION]: 'Optional permission to receive A Social Toolkit product updates and promotional communications.',
  [ConsentType.HOST_GUEST_DATA_DECLARATION]: 'Host declaration confirming authorization or personal relationship to invite listed guests for an event.'
};

function createHttpError(message, statusCode, code, details) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  if (details) err.details = details;
  return err;
}

export function getPolicyVersions() {
  return {
    PRIVACY_POLICY: config.legal.privacyPolicyVersion,
    TERMS_AND_CONDITIONS: config.legal.termsVersion,
    CONTACT_DATA_PROCESSING: config.legal.contactConsentVersion,
    PROMOTIONAL_COMMUNICATION: config.legal.promotionalConsentVersion,
    HOST_GUEST_DATA_DECLARATION: config.legal.hostDeclarationVersion
  };
}

export function getPublicConsentMetadata() {
  return {
    versions: getPolicyVersions(),
    texts: CONSENT_TEXTS,
    purposes: DEFAULT_PURPOSES
  };
}

export async function recordConsentDecision({
  userId,
  consentType,
  status = ConsentStatus.GRANTED,
  source,
  purpose,
  ipAddress = null,
  userAgent = null,
  metadata = undefined
}) {
  if (!userId) {
    throw createHttpError('User ID is required to record consent', 400, 'INVALID_CONSENT_REQUEST');
  }
  if (!Object.values(ConsentType).includes(consentType)) {
    throw createHttpError(`Unsupported consent type: ${consentType}`, 400, 'INVALID_CONSENT_TYPE');
  }

  const versions = getPolicyVersions();
  const policyVersion = versions[consentType];
  const resolvedPurpose = purpose || DEFAULT_PURPOSES[consentType];
  const now = new Date();

  const existing = await prisma.userConsent.findUnique({
    where: {
      userId_consentType: { userId, consentType }
    }
  });

  let action = status === ConsentStatus.WITHDRAWN ? 'WITHDRAWN' : 'GRANTED';
  if (status === ConsentStatus.GRANTED) {
    if (consentType === ConsentType.HOST_GUEST_DATA_DECLARATION) {
      action = 'DECLARATION_CONFIRMED';
    } else if (
      existing &&
      (existing.status === ConsentStatus.WITHDRAWN || existing.policyVersion !== policyVersion)
    ) {
      action = 'RE_CONSENTED';
    }
  }

  return prisma.$transaction(async (tx) => {
    const consentRecord = await tx.userConsent.upsert({
      where: {
        userId_consentType: { userId, consentType }
      },
      create: {
        userId,
        consentType,
        status,
        policyVersion,
        purpose: resolvedPurpose,
        source,
        grantedAt: status === ConsentStatus.GRANTED ? now : null,
        withdrawnAt: status === ConsentStatus.WITHDRAWN ? now : null,
        ipAddress,
        userAgent
      },
      update: {
        status,
        policyVersion,
        purpose: resolvedPurpose,
        source,
        ...(status === ConsentStatus.GRANTED
          ? { grantedAt: now, withdrawnAt: null }
          : { withdrawnAt: now }),
        ipAddress,
        userAgent
      }
    });

    await tx.consentAuditEvent.create({
      data: {
        userId,
        consentType,
        action,
        policyVersion,
        source,
        purpose: resolvedPurpose,
        ipAddress,
        userAgent,
        metadata: metadata || undefined
      }
    });

    return consentRecord;
  });
}

export async function recordRegistrationConsents({
  userId,
  consents,
  ipAddress = null,
  userAgent = null,
  source = 'REGISTRATION_EMAIL_OTP'
}) {
  if (!consents || consents.privacyPolicyAccepted !== true || consents.termsAccepted !== true) {
    throw createHttpError(
      'You must accept both the Privacy Policy and Terms & Conditions to create an account.',
      400,
      'REGISTRATION_CONSENT_REQUIRED'
    );
  }

  await recordConsentDecision({
    userId,
    consentType: ConsentType.PRIVACY_POLICY,
    status: ConsentStatus.GRANTED,
    source,
    ipAddress,
    userAgent
  });

  await recordConsentDecision({
    userId,
    consentType: ConsentType.TERMS_AND_CONDITIONS,
    status: ConsentStatus.GRANTED,
    source,
    ipAddress,
    userAgent
  });

  // Contact consent is completely separate from Privacy/Terms acceptance.
  if (consents.contactConsentGranted === true) {
    await recordConsentDecision({
      userId,
      consentType: ConsentType.CONTACT_DATA_PROCESSING,
      status: ConsentStatus.GRANTED,
      source,
      ipAddress,
      userAgent
    });
  }

  // Promotional consent is optional and defaults to unchecked / WITHDRAWN.
  await recordConsentDecision({
    userId,
    consentType: ConsentType.PROMOTIONAL_COMMUNICATION,
    status:
      consents.promotionalConsentGranted === true
        ? ConsentStatus.GRANTED
        : ConsentStatus.WITHDRAWN,
    source,
    ipAddress,
    userAgent
  });

  return getUserConsentState(userId);
}

export async function getUserConsentState(userId) {
  const versions = getPolicyVersions();

  const [records, auditTrail] = await Promise.all([
    prisma.userConsent.findMany({
      where: { userId },
      orderBy: { consentType: 'asc' }
    }),
    prisma.consentAuditEvent.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30
    })
  ]);

  const byType = {};
  for (const record of records) {
    byType[record.consentType] = record;
  }

  const contactRecord = byType[ConsentType.CONTACT_DATA_PROCESSING] || null;
  let contactConsentReason = 'MISSING';
  if (contactRecord) {
    if (contactRecord.status !== ConsentStatus.GRANTED) {
      contactConsentReason = 'WITHDRAWN';
    } else if (contactRecord.policyVersion !== versions.CONTACT_DATA_PROCESSING) {
      contactConsentReason = 'VERSION_OUTDATED';
    } else {
      contactConsentReason = 'GRANTED';
    }
  }

  const summary = {
    hasPrivacyPolicy:
      byType[ConsentType.PRIVACY_POLICY]?.status === ConsentStatus.GRANTED,
    hasTerms:
      byType[ConsentType.TERMS_AND_CONDITIONS]?.status === ConsentStatus.GRANTED,
    hasContactConsent: contactConsentReason === 'GRANTED',
    contactConsentReason,
    needsContactReconsent: contactConsentReason !== 'GRANTED',
    hasPromotionalConsent:
      byType[ConsentType.PROMOTIONAL_COMMUNICATION]?.status === ConsentStatus.GRANTED,
    hasHostGuestDeclaration:
      byType[ConsentType.HOST_GUEST_DATA_DECLARATION]?.status === ConsentStatus.GRANTED
  };

  return {
    versions,
    consents: byType,
    summary,
    auditTrail
  };
}

export async function requireContactConsent(userId) {
  if (!userId) {
    throw createHttpError(
      'Authentication required before accessing contact data.',
      401,
      'UNAUTHORIZED'
    );
  }

  const versions = getPolicyVersions();
  const record = await prisma.userConsent.findUnique({
    where: {
      userId_consentType: {
        userId,
        consentType: ConsentType.CONTACT_DATA_PROCESSING
      }
    }
  });

  if (!record) {
    throw createHttpError(
      'Explicit contact data processing consent is required before accessing, importing, or managing contacts.',
      403,
      'CONTACT_CONSENT_REQUIRED',
      { reason: 'MISSING', requiredVersion: versions.CONTACT_DATA_PROCESSING }
    );
  }

  if (record.status !== ConsentStatus.GRANTED) {
    throw createHttpError(
      'Contact data processing consent has been withdrawn. Please re-enable contact permission in Privacy & Consent Preferences to access contacts.',
      403,
      'CONTACT_CONSENT_REQUIRED',
      { reason: 'WITHDRAWN', requiredVersion: versions.CONTACT_DATA_PROCESSING }
    );
  }

  if (record.policyVersion !== versions.CONTACT_DATA_PROCESSING) {
    throw createHttpError(
      'Our Contact Data Processing policy has been updated. Please review and re-confirm consent before accessing contacts.',
      403,
      'CONTACT_CONSENT_REQUIRED',
      {
        reason: 'VERSION_OUTDATED',
        acceptedVersion: record.policyVersion,
        requiredVersion: versions.CONTACT_DATA_PROCESSING
      }
    );
  }

  return record;
}

export async function requireHostGuestDeclaration({
  userId,
  hostDeclarationAccepted,
  source = 'EXCEL_IMPORT_CONFIRM',
  ipAddress = null,
  userAgent = null,
  metadata = undefined
}) {
  if (hostDeclarationAccepted !== true) {
    throw createHttpError(
      'Please confirm the host guest-data declaration before importing or adding guest contacts.',
      400,
      'HOST_DECLARATION_REQUIRED'
    );
  }

  return recordConsentDecision({
    userId,
    consentType: ConsentType.HOST_GUEST_DATA_DECLARATION,
    status: ConsentStatus.GRANTED,
    source,
    ipAddress,
    userAgent,
    metadata
  });
}

export async function createDataDeletionRequest({
  userId,
  scope = 'CONTACTS',
  notes = '',
  ipAddress = null,
  userAgent = null
}) {
  const versions = getPolicyVersions();
  const subject =
    scope === 'ACCOUNT'
      ? 'Account & Personal Data Deletion Request'
      : 'Imported Contact Data Deletion Request';

  const message =
    `User requested deletion of ${scope === 'ACCOUNT' ? 'entire account and associated records' : 'all imported guest contacts'}.` +
    (notes ? `\n\nUser notes: ${notes}` : '');

  return prisma.$transaction(async (tx) => {
    const ticket = await tx.supportTicket.create({
      data: {
        userId,
        subject,
        message,
        category: 'GENERAL',
        priority: 'HIGH',
        status: 'OPEN'
      }
    });

    await tx.consentAuditEvent.create({
      data: {
        userId,
        consentType: ConsentType.CONTACT_DATA_PROCESSING,
        action: 'DELETION_REQUESTED',
        policyVersion: versions.CONTACT_DATA_PROCESSING,
        source: 'PRIVACY_SETTINGS',
        purpose: `User initiated ${scope} data deletion request`,
        ipAddress,
        userAgent,
        metadata: { ticketId: ticket.id, scope }
      }
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: 'USER_DATA_DELETION_REQUESTED',
        resourceType: 'SupportTicket',
        resourceId: ticket.id,
        metadata: JSON.stringify({ scope, ticketId: ticket.id }),
        ipAddress: ipAddress || '0.0.0.0',
        userAgent
      }
    });

    return ticket;
  });
}
