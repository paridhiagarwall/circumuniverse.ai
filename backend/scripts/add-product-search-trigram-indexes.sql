-- getProducts (productController.js) searches nameEn/nameHi/brand with
-- ILIKE '%keyword%' — a leading wildcard, which a normal btree index can't
-- help with at all, so every keyword search is a full sequential scan of
-- the Product table. Fine at a few hundred rows (issue #139), a real cost
-- once the catalogue grows.
--
-- pg_trgm's GIN indexes speed up ILIKE with a leading wildcard by matching
-- 3-character fragments instead of needing an anchored prefix. Idempotent:
-- safe to run twice.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "product_name_en_trgm_idx" ON "Product" USING gin ("nameEn" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "product_name_hi_trgm_idx" ON "Product" USING gin ("nameHi" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "product_brand_trgm_idx" ON "Product" USING gin ("brand" gin_trgm_ops);
