-- Phase 1 of the multi-tenant (CircumUniverse) transformation: tenant foundation.
--
-- Adds the Tenant table, creates Tenant 1 (the existing business) and gives every
-- tenant-owned table a tenantId. ADD COLUMN ... DEFAULT fills every existing row
-- with Tenant 1 in one metadata-only step, so there is no separate backfill pass
-- and no window with NULLs. The default also keeps the previous release working
-- unchanged if it has to be redeployed (it never writes tenantId, and rows get
-- Tenant 1). Idempotent: safe to run twice.
--
-- Verify afterwards with scripts/verification/tenant-foundation-check.sql.
-- Rollback: the previous release ignores the new columns, so rolling back is
-- redeploying it. Dropping the columns is a deliberate later step, not part of this.

CREATE TABLE IF NOT EXISTS "Tenant" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "industryTemplate" TEXT,
  "country" TEXT NOT NULL DEFAULT 'IN',
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  "updatedAt" TIMESTAMPTZ DEFAULT now()
);

INSERT INTO "Tenant" ("id", "slug", "name", "status")
VALUES ('00000000-0000-0000-0000-000000000001', 'sne', 'SNE', 'active')
ON CONFLICT ("id") DO NOTHING;

ALTER TABLE "Category" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Category_tenantId_idx" ON "Category" ("tenantId");
ALTER TABLE "Subcategory" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Subcategory_tenantId_idx" ON "Subcategory" ("tenantId");
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Product_tenantId_idx" ON "Product" ("tenantId");
ALTER TABLE "ProductSpec" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "ProductSpec_tenantId_idx" ON "ProductSpec" ("tenantId");
ALTER TABLE "ProductPriceTier" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "ProductPriceTier_tenantId_idx" ON "ProductPriceTier" ("tenantId");
ALTER TABLE "ProductTax" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "ProductTax_tenantId_idx" ON "ProductTax" ("tenantId");
ALTER TABLE "ProductStock" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "ProductStock_tenantId_idx" ON "ProductStock" ("tenantId");
ALTER TABLE "StockMovement" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "StockMovement_tenantId_idx" ON "StockMovement" ("tenantId");
ALTER TABLE "CartItem" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "CartItem_tenantId_idx" ON "CartItem" ("tenantId");
ALTER TABLE "WishlistItem" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "WishlistItem_tenantId_idx" ON "WishlistItem" ("tenantId");
ALTER TABLE "Review" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Review_tenantId_idx" ON "Review" ("tenantId");
ALTER TABLE "SavedAddress" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "SavedAddress_tenantId_idx" ON "SavedAddress" ("tenantId");
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Order_tenantId_idx" ON "Order" ("tenantId");
ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "OrderItem_tenantId_idx" ON "OrderItem" ("tenantId");
ALTER TABLE "OrderCharge" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "OrderCharge_tenantId_idx" ON "OrderCharge" ("tenantId");
ALTER TABLE "OrderMessage" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "OrderMessage_tenantId_idx" ON "OrderMessage" ("tenantId");
ALTER TABLE "Timeline" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Timeline_tenantId_idx" ON "Timeline" ("tenantId");
ALTER TABLE "Quotation" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Quotation_tenantId_idx" ON "Quotation" ("tenantId");
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "Invoice_tenantId_idx" ON "Invoice" ("tenantId");
ALTER TABLE "CreditNote" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "CreditNote_tenantId_idx" ON "CreditNote" ("tenantId");
ALTER TABLE "InvoiceCounter" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "InvoiceCounter_tenantId_idx" ON "InvoiceCounter" ("tenantId");
ALTER TABLE "AppSetting" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "AppSetting_tenantId_idx" ON "AppSetting" ("tenantId");
ALTER TABLE "AdminAuditLog" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "AdminAuditLog_tenantId_idx" ON "AdminAuditLog" ("tenantId");
ALTER TABLE "CircumlyFeedback" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "CircumlyFeedback_tenantId_idx" ON "CircumlyFeedback" ("tenantId");
ALTER TABLE "PushSubscription" ADD COLUMN IF NOT EXISTS "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id");
CREATE INDEX IF NOT EXISTS "PushSubscription_tenantId_idx" ON "PushSubscription" ("tenantId");
