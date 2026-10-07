-- Phase 8a: a record of each payment a tenant's customers make on orders.
--
-- One row per gateway payment, unique per (tenant, provider, payment id): the
-- constraint is what makes duplicate browser callbacks and webhooks harmless.
-- Existing orders keep their razorpayOrderId/razorpayPaymentId columns; history
-- before this change is not back-filled (the order row remains the record).
-- Idempotent. Rollback: drop the table.

CREATE TABLE IF NOT EXISTS "Payment" (
  "tenantId" TEXT NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES "Tenant"("id"),
  "id" TEXT PRIMARY KEY,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL DEFAULT 'razorpay',
  "providerOrderId" TEXT,
  "providerPaymentId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'captured',
  "source" TEXT NOT NULL DEFAULT 'verify',
  "note" TEXT,
  "createdAt" TIMESTAMPTZ DEFAULT now(),
  UNIQUE ("tenantId", "provider", "providerPaymentId")
);
CREATE INDEX IF NOT EXISTS "Payment_orderId_idx" ON "Payment" ("orderId");

