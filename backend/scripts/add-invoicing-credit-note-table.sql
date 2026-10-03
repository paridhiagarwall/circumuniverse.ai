-- New table for credit notes (issue #95); idempotent. Requires "Invoice"
-- (scripts/add-invoice-tables.sql) to exist first.
CREATE TABLE IF NOT EXISTS "CreditNote" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "invoiceId" TEXT NOT NULL REFERENCES "Invoice"("id") ON DELETE CASCADE,
  "orderId" TEXT NOT NULL,
  "number" TEXT NOT NULL UNIQUE,
  "issuedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "invoiceNumber" TEXT NOT NULL,
  "invoiceDate" TIMESTAMPTZ NOT NULL,
  "seller" JSONB NOT NULL,
  "buyer" JSONB NOT NULL,
  "reason" TEXT NOT NULL,
  "tax" JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS "creditnote_order_idx" ON "CreditNote" ("orderId");
