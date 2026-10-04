-- Phase 9a: plans, subscriptions and usage.
--
-- Tables for what a TENANT pays CircumUniverse (separate from what a tenant's
-- customers pay on orders), the starting plans (sizes are placeholders; prices
-- are deliberately unset), and an unlimited 'internal' subscription for Tenant 1
-- so the existing business is never limited or billed. Plans are created without
-- overwriting any row a platform admin has edited. Idempotent.
-- Verify with scripts/verification/tenant-plans-check.sql.

CREATE TABLE IF NOT EXISTS "Plan" (
  "key" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "limits" JSONB NOT NULL DEFAULT '{}',
  "priceMonthly" INTEGER,
  "trialDays" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS "Subscription" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL UNIQUE REFERENCES "Tenant"("id"),
  "planKey" TEXT NOT NULL REFERENCES "Plan"("key"),
  "status" TEXT NOT NULL DEFAULT 'trial',
  "trialEndsAt" TIMESTAMPTZ,
  "currentPeriodEnd" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "UsageRecord" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "metric" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "meta" JSONB,
  "createdAt" TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "UsageRecord_tenant_metric_idx" ON "UsageRecord" ("tenantId", "metric", "createdAt");

CREATE TABLE IF NOT EXISTS "BillingEvent" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "type" TEXT NOT NULL,
  "payload" JSONB,
  "actor" TEXT,
  "createdAt" TIMESTAMPTZ DEFAULT now()
);

INSERT INTO "Plan" ("key", "name", "limits", "trialDays", "active") VALUES
  ('internal', 'Internal', '{"maxUsers":null,"maxProducts":null,"maxCustomers":null,"maxOrdersPerMonth":null,"aiRequestsPerMonth":null,"storageMb":null,"bulkImport":true}', 0, false),
  ('trial', 'Free trial', '{"maxUsers":3,"maxProducts":100,"maxCustomers":100,"maxOrdersPerMonth":100,"aiRequestsPerMonth":50,"storageMb":200,"bulkImport":true}', 14, true),
  ('starter', 'Starter', '{"maxUsers":5,"maxProducts":500,"maxCustomers":500,"maxOrdersPerMonth":500,"aiRequestsPerMonth":300,"storageMb":1000,"bulkImport":true}', 0, true),
  ('growth', 'Growth', '{"maxUsers":20,"maxProducts":5000,"maxCustomers":5000,"maxOrdersPerMonth":5000,"aiRequestsPerMonth":3000,"storageMb":10000,"bulkImport":true}', 0, true)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "Subscription" ("id", "tenantId", "planKey", "status") SELECT gen_random_uuid()::text, '00000000-0000-0000-0000-000000000001', 'internal', 'active'
WHERE NOT EXISTS (SELECT 1 FROM "Subscription" WHERE "tenantId" = '00000000-0000-0000-0000-000000000001');

