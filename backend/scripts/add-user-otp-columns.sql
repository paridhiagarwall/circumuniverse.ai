-- Prod runs sequelize.sync({ alter: false }), so these new User.otp* columns
-- (added alongside removing the hardcoded '0000' OTP) must be run against
-- prod Postgres before that deploy, same class of migration as
-- add-product-min-order.sql.
-- TIMESTAMPTZ, not TIMESTAMP: Sequelize's DataTypes.DATE reads/writes this
-- column assuming timezone-aware storage. A plain TIMESTAMP (no tz) silently
-- corrupts the value by the server's UTC offset on every write, which made
-- every freshly issued OTP look already-expired in dev (server runs IST).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "otpHash" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "otpExpiresAt" TIMESTAMPTZ;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "otpPurpose" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "otpAttempts" INTEGER NOT NULL DEFAULT 0;
