-- Product.deletedAt: soft-delete flag. deleteProduct used to call
-- product.destroy() outright, which left OrderItem.productId (a plain
-- column, no FK constraint) dangling on every historical order that had
-- ever included the product. Marking deletedAt instead keeps the row
-- resolvable forever; every customer/admin-facing query now filters
-- deletedAt IS NULL (see productController.js).
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ;
