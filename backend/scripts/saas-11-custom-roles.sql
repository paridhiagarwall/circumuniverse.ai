-- Custom roles: a workspace can define its own named role as a list of
-- permissions. A member holds either a built-in role or role 'custom' plus a
-- roleId pointing here. Idempotent.
-- Rollback: UPDATE "TenantMembership" SET "role"='viewer', "roleId"=NULL WHERE "role"='custom'; ALTER TABLE "TenantMembership" DROP COLUMN "roleId"; DROP TABLE "TenantRole";
CREATE TABLE IF NOT EXISTS "TenantRole" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "permissions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "name")
);

ALTER TABLE "TenantMembership" ADD COLUMN IF NOT EXISTS "roleId" TEXT REFERENCES "TenantRole"("id");
