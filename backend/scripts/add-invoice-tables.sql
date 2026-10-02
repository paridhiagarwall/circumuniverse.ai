-- New tables for tax invoices (issues #90, #91, #93); idempotent.
CREATE TABLE IF NOT EXISTS "InvoiceCounter" (
  "kind" TEXT NOT NULL,
  "fy" TEXT NOT NULL,
  "last" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("kind", "fy")
);
CREATE TABLE IF NOT EXISTS "Invoice" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "orderId" TEXT NOT NULL UNIQUE REFERENCES "Order"("id") ON DELETE CASCADE,
  "number" TEXT NOT NULL UNIQUE,
  "issuedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "seller" JSONB NOT NULL,
  "buyer" JSONB NOT NULL,
  "lines" JSONB NOT NULL,
  "tax" JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS "ProductTax" (
  "productId" TEXT PRIMARY KEY REFERENCES "Product"("id") ON DELETE CASCADE,
  "hsnCode" TEXT NOT NULL
);
