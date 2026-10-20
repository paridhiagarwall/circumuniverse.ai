-- Product.type: distinguishes a physical product from a sellable service
-- (e.g. "AC Repair, 500"). Defaults every existing row to 'product' so
-- nothing already in the catalogue changes behaviour. A service never gets
-- a ProductStock row and the frontend never shows stock UI for one.
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'product';
ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_type_check";
ALTER TABLE "Product" ADD CONSTRAINT "Product_type_check" CHECK ("type" IN ('product', 'service'));
