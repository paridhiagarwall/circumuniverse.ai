-- Storefront branding: a small JSON object per workspace (tagline, primaryColor,
-- logoUrl). Validated by the API, never trusted as markup. Idempotent.
-- Rollback: ALTER TABLE "Tenant" DROP COLUMN "brand";
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brand" JSONB;
