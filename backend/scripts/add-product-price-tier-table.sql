-- Quantity price breaks (issue #107); idempotent. A product with no rows has
-- no breaks and sells at its normal price.
CREATE TABLE IF NOT EXISTS "ProductPriceTier" (
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE,
  "minQty" INTEGER NOT NULL CHECK ("minQty" >= 2),
  "unitPrice" DOUBLE PRECISION NOT NULL CHECK ("unitPrice" > 0),
  PRIMARY KEY ("productId", "minQty")
);
