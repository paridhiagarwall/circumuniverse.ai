-- Quotation.orderId referenced Order with no ON DELETE action, unlike every
-- other Order-child table (OrderItem, Timeline), which correctly cascade.
-- Deleting an order that had ever been quoted (POST /api/orders/:id/pay's
-- sibling admin path, DELETE /api/orders/:id) failed with an unhandled
-- SequelizeForeignKeyConstraintError (500) instead of removing the order.
ALTER TABLE "Quotation" DROP CONSTRAINT "Quotation_orderId_fkey";
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE;
