-- Phase 12a: platform support access grants and platform-wide audit events.
--
-- A platform administrator has no standing access to any tenant. A grant is the
-- only way in: it names the tenant, the person, a reason and an expiry, and can
-- be revoked. Idempotent. Rollback: drop the table (nothing else depends on it).

CREATE TABLE IF NOT EXISTS "SupportAccessGrant" (
  "id" TEXT PRIMARY KEY,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id"),
  "platformUserId" TEXT NOT NULL REFERENCES "User"("id"),
  "reason" TEXT NOT NULL,
  "grantedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "revokedAt" TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS "SupportAccessGrant_tenant_idx" ON "SupportAccessGrant" ("tenantId", "platformUserId");

-- Platform-wide audit events (for example plan edits) belong to no single tenant.
ALTER TABLE "AdminAuditLog" ALTER COLUMN "tenantId" DROP NOT NULL;
