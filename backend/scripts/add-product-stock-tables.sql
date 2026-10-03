-- Optional per-product stock tracking and its ledger (issues #156, #157, #162);
-- idempotent. A product with no ProductStock row is untracked (unchanged).
CREATE TABLE IF NOT EXISTS "ProductStock" (
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE,
  "quantity" INTEGER NOT NULL CHECK ("quantity" >= 0),
  "lowStockThreshold" INTEGER CHECK ("lowStockThreshold" >= 0)
);
CREATE TABLE IF NOT EXISTS "StockMovement" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "productId" TEXT NOT NULL,
  "orderId" TEXT,
  "delta" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "stockmovement_order_idx" ON "StockMovement" ("orderId");
CREATE INDEX IF NOT EXISTS "stockmovement_product_idx" ON "StockMovement" ("productId", "createdAt");
