-- New table (issue #116); idempotent, safe to run twice.
CREATE TABLE IF NOT EXISTS "OrderMessage" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE CASCADE,
  "senderId" TEXT NOT NULL REFERENCES "User"("id"),
  "senderRole" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "ordermessage_order_idx" ON "OrderMessage" ("orderId", "createdAt");
