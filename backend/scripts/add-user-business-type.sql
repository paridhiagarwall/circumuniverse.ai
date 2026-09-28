-- Circumly onboarding collects what the customer's business does. Prod runs
-- sequelize.sync({ alter: false }), so the column won't appear on its own —
-- run this against the real Supabase DB before the Circumly deploy goes live,
-- or every User query in prod breaks. Idempotent: safe to run twice.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "businessType" TEXT;
