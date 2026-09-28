-- User.phoneCountry has been in the Sequelize model (and in prod) for a while
-- but was never in schema.sql, so a fresh database built from that file broke
-- sign-up and login. Idempotent: a no-op wherever the column already exists,
-- which includes production.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phoneCountry" TEXT NOT NULL DEFAULT 'IN';
