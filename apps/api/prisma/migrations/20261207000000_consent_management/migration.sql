-- Additive, non-destructive migration for UserConsent and ConsentAuditEvent

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ConsentType') THEN
    CREATE TYPE "ConsentType" AS ENUM (
      'PRIVACY_POLICY',
      'TERMS_AND_CONDITIONS',
      'CONTACT_DATA_PROCESSING',
      'PROMOTIONAL_COMMUNICATION',
      'HOST_GUEST_DATA_DECLARATION'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ConsentStatus') THEN
    CREATE TYPE "ConsentStatus" AS ENUM ('GRANTED', 'WITHDRAWN');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "UserConsent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "consentType" "ConsentType" NOT NULL,
  "status" "ConsentStatus" NOT NULL DEFAULT 'GRANTED',
  "policyVersion" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3),
  "withdrawnAt" TIMESTAMP(3),
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserConsent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UserConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserConsent_userId_consentType_key" ON "UserConsent"("userId", "consentType");
CREATE INDEX IF NOT EXISTS "UserConsent_userId_status_idx" ON "UserConsent"("userId", "status");
CREATE INDEX IF NOT EXISTS "UserConsent_consentType_policyVersion_idx" ON "UserConsent"("consentType", "policyVersion");

CREATE TABLE IF NOT EXISTS "ConsentAuditEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "consentType" "ConsentType" NOT NULL,
  "action" TEXT NOT NULL,
  "policyVersion" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "purpose" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConsentAuditEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ConsentAuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ConsentAuditEvent_userId_createdAt_idx" ON "ConsentAuditEvent"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsentAuditEvent_consentType_idx" ON "ConsentAuditEvent"("consentType");
