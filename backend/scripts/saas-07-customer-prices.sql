-- Phase 5a: prices agreed with one customer for one product (contract prices).
-- Replaces the normal price for that customer; quantity breaks still apply when
-- lower. Idempotent. Rollback: drop the table (orders keep the price they were charged).

CREATE TABLE IF NOT EXISTS "CustomerPrice" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "unitPrice" DOUBLE PRECISION NOT NULL,
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "userId", "productId")
);

