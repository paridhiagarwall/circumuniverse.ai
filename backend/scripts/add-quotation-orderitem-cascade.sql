-- schema.sql has always declared Quotation.orderItemId REFERENCES OrderItem(id)
-- ON DELETE CASCADE, but the live DB never actually had that constraint —
-- only Quotation.orderId got fixed (see cascade-quotation-order-delete.sql).
-- Deleting an OrderItem directly (rather than its whole Order) left its
-- Quotation rows orphaned, still referencing an orderItemId that no longer
-- exists. Idempotent: safe to run whether or not a constraint already exists.

-- Clean up existing orphans first — a constraint can't be added while rows
-- violate it.
DELETE FROM "Quotation" q WHERE NOT EXISTS (
  SELECT 1 FROM "OrderItem" oi WHERE oi.id = q."orderItemId"
);
DELETE FROM "Quotation" q WHERE NOT EXISTS (
  SELECT 1 FROM "Order" o WHERE o.id = q."orderId"
);

ALTER TABLE "Quotation" DROP CONSTRAINT IF EXISTS "Quotation_orderItemId_fkey";
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_orderItemId_fkey"
  FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE CASCADE;

-- orderId's constraint was already fixed on production by the script above,
-- but re-applied here too, idempotently, for any environment (e.g. local
-- dev) where it's still missing.
ALTER TABLE "Quotation" DROP CONSTRAINT IF EXISTS "Quotation_orderId_fkey";
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE;
