-- Customer groups: a named group with one percentage discount off the normal
-- price (e.g. "Wholesale 10%"). A customer belongs to at most one group, stored
-- on their profile. Idempotent. Rollback: ALTER TABLE "CustomerProfile" DROP COLUMN "groupId"; DROP TABLE "CustomerGroup";
CREATE TABLE IF NOT EXISTS "CustomerGroup" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("discountPercent" >= 0 AND "discountPercent" <= 50),
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "name")
);

ALTER TABLE "CustomerProfile" ADD COLUMN IF NOT EXISTS "groupId" TEXT REFERENCES "CustomerGroup"("id") ON DELETE SET NULL;
