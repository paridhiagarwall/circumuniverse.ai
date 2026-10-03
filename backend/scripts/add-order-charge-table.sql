-- New table for freight / repeat-customer discount frozen per order
-- (issues #164, #115); idempotent. Orders without a row mean 0 / 0.
CREATE TABLE IF NOT EXISTS "OrderCharge" (
  "orderId" TEXT PRIMARY KEY REFERENCES "Order"("id") ON DELETE CASCADE,
  "freight" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0
);
