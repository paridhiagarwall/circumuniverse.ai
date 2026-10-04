-- Phase 2a: link users to tenants.
--
-- Creates TenantMembership and gives every existing user a membership in
-- Tenant 1: users with role 'admin' become 'admin' (the earliest-created admin
-- becomes 'owner' so the tenant always has one), everyone else becomes
-- 'customer'. Only users without a membership are touched, so it is safe to run
-- twice. Does not change User.role, which the current release still reads.
-- Verify with scripts/verification/tenant-membership-check.sql.

CREATE TABLE IF NOT EXISTS "TenantMembership" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "role" TEXT NOT NULL DEFAULT 'customer',
  "status" TEXT NOT NULL DEFAULT 'active',
  "joinedAt" TIMESTAMPTZ DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "TenantMembership_userId_tenantId_key" ON "TenantMembership" ("userId", "tenantId");
CREATE INDEX IF NOT EXISTS "TenantMembership_tenantId_idx" ON "TenantMembership" ("tenantId");

INSERT INTO "TenantMembership" ("id", "userId", "tenantId", "role", "status", "joinedAt")
SELECT gen_random_uuid()::text, u."id", '00000000-0000-0000-0000-000000000001',
       CASE WHEN u."role" = 'admin' THEN 'admin' ELSE 'customer' END,
       'active', COALESCE(u."createdAt", now())
FROM "User" u
WHERE NOT EXISTS (SELECT 1 FROM "TenantMembership" m WHERE m."userId" = u."id" AND m."tenantId" = '00000000-0000-0000-0000-000000000001');

-- The tenant needs an owner: promote the earliest admin if there is none yet.
UPDATE "TenantMembership" SET "role" = 'owner'
WHERE "id" = (
  SELECT m."id" FROM "TenantMembership" m JOIN "User" u ON u."id" = m."userId"
  WHERE m."tenantId" = '00000000-0000-0000-0000-000000000001' AND m."role" = 'admin'
  ORDER BY u."createdAt" ASC NULLS LAST, m."id" ASC LIMIT 1
)
AND NOT EXISTS (SELECT 1 FROM "TenantMembership" WHERE "tenantId" = '00000000-0000-0000-0000-000000000001' AND "role" = 'owner');
