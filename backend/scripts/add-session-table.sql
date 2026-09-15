-- Prod runs sequelize.sync({ alter: false }), so this new table must exist
-- before that deploy, same class of migration as add-user-otp-columns.sql.
-- TIMESTAMPTZ, not TIMESTAMP: Sequelize's DataTypes.DATE requires
-- timezone-aware storage (see add-user-otp-columns.sql's note on the same
-- mistake — plain TIMESTAMP silently corrupted values by the server's UTC
-- offset).
CREATE TABLE IF NOT EXISTS "Session" (
  "id" TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "userAgent" TEXT,
  "ip" TEXT,
  "lastActiveAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "revokedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
