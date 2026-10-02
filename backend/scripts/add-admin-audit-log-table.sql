-- Production runs sequelize.sync({ alter: false }), which creates a missing
-- TABLE but never ALTERs an existing one — a brand new table like this one is
-- actually fine to let sync() create on its own next deploy. Run explicitly
-- anyway, same as every other migration here, so the column types are the
-- intended ones (TIMESTAMPTZ, matching Sequelize's DataTypes.DATE) rather
-- than whatever sync() would infer. Idempotent: safe to run twice.
CREATE TABLE IF NOT EXISTS "AdminAuditLog" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "adminId" TEXT NOT NULL REFERENCES "User"("id"),
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "adminauditlog_created_idx" ON "AdminAuditLog" ("createdAt" DESC);
