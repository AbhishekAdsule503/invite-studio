import apiClient from '@/lib/api';

export type ConsentTypeValue =
  | 'PRIVACY_POLICY'
  | 'TERMS_AND_CONDITIONS'
  | 'CONTACT_DATA_PROCESSING'
  | 'PROMOTIONAL_COMMUNICATION'
  | 'HOST_GUEST_DATA_DECLARATION';

export type ConsentStatusValue = 'GRANTED' | 'WITHDRAWN';

export interface UserConsentRecord {
  id: string;
  userId: string;
  consentType: ConsentTypeValue;
  status: ConsentStatusValue;
  policyVersion: string;
  purpose: string;
  source: string;
  grantedAt: string | null;
  withdrawnAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentAuditEventRecord {
  id: string;
  consentType: ConsentTypeValue;
  action: string;
  policyVersion: string;
  source: string;
  purpose?: string | null;
  createdAt: string;
}

export interface ConsentSummary {
  hasPrivacyPolicy: boolean;
  hasTerms: boolean;
  hasContactConsent: boolean;
  contactConsentReason: 'MISSING' | 'WITHDRAWN' | 'VERSION_OUTDATED' | 'GRANTED';
  needsContactReconsent: boolean;
  hasPromotionalConsent: boolean;
  hasHostGuestDeclaration: boolean;
}

export interface UserConsentStateResponse {
  success: boolean;
  versions: Record<ConsentTypeValue, string>;
  consents: Partial<Record<ConsentTypeValue, UserConsentRecord>>;
  summary: ConsentSummary;
  auditTrail: ConsentAuditEventRecord[];
}

export const consentService = {
  async getVersions(): Promise<{
    versions: Record<ConsentTypeValue, string>;
    texts: Record<string, string>;
  }> {
    const res = await apiClient.get('/consents/versions');
    return res.data;
  },

  async getMyConsents(): Promise<UserConsentStateResponse> {
    const res = await apiClient.get<UserConsentStateResponse>('/consents');
    return res.data;
  },

  async grantConsent(
    consentType: ConsentTypeValue,
    source: string,
    purpose?: string
  ): Promise<UserConsentStateResponse> {
    const res = await apiClient.post<UserConsentStateResponse>('/consents/grant', {
      consentType,
      source,
      ...(purpose ? { purpose } : {})
    });
    return res.data;
  },

  async withdrawConsent(
    consentType: 'CONTACT_DATA_PROCESSING' | 'PROMOTIONAL_COMMUNICATION',
    source: string,
    reason?: string
  ): Promise<UserConsentStateResponse> {
    const res = await apiClient.post<UserConsentStateResponse>('/consents/withdraw', {
      consentType,
      source,
      ...(reason ? { reason } : {})
    });
    return res.data;
  },

  async submitDeletionRequest(
    scope: 'CONTACTS' | 'ACCOUNT' = 'CONTACTS',
    notes?: string
  ): Promise<{ success: boolean; message: string; ticketId: string } & UserConsentStateResponse> {
    const res = await apiClient.post('/consents/deletion-request', {
      scope,
      ...(notes ? { notes } : {})
    });
    return res.data;
  }
};
