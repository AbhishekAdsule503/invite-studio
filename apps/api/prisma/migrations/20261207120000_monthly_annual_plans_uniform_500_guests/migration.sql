-- Safe additive migration for Monthly & Annual plan entitlements and uniform 500-guest-per-event limits

ALTER TABLE "SubscriptionPlan"
  ADD COLUMN IF NOT EXISTS "maxContactsYearly" INTEGER NOT NULL DEFAULT 750,
  ADD COLUMN IF NOT EXISTS "maxCampaignsPerMonthYearly" INTEGER NOT NULL DEFAULT 4;

ALTER TABLE "SubscriptionPlan"
  ALTER COLUMN "maxGuestsPerEvent" SET DEFAULT 500;
