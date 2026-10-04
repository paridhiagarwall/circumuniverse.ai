-- Phase 1b: per-tenant uniqueness.
--
-- Slugs, invoice numbers, credit-note numbers, settings keys and invoice
-- counters were unique across the whole database. With several tenants each
-- must be unique per tenant instead, or tenant B could not use a slug, a
-- number or a setting that tenant A already has, and one tenant's invoice
-- sequence would be shared with another's.
--
-- Existing global uniqueness implies per-tenant uniqueness, so the new
-- constraints cannot fail on current data. The old single-column constraints
-- are looked up by what they cover (their names depend on how the database was
-- built), then replaced. Idempotent: safe to run twice.
-- Verify with scripts/verification/tenant-uniqueness-check.sql.

DO $$
DECLARE r record;
BEGIN
  -- single-column UNIQUE constraints on the columns that become per-tenant
  FOR r IN
    SELECT c.conname, t.relname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE c.contype = 'u' AND n.nspname = current_schema() AND array_length(c.conkey, 1) = 1
      AND (t.relname, (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attnum = c.conkey[1]))
          IN (('Category','slug'),('Subcategory','slug'),('Product','slug'),('Invoice','number'),('CreditNote','number'))
  LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.relname, r.conname);
  END LOOP;

  -- the same, when it was created as a bare unique index rather than a constraint
  FOR r IN
    SELECT i.relname AS idx
    FROM pg_index x
    JOIN pg_class i ON i.oid = x.indexrelid
    JOIN pg_class t ON t.oid = x.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE x.indisunique AND NOT x.indisprimary AND x.indnatts = 1 AND n.nspname = current_schema()
      AND NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conindid = x.indexrelid)
      AND (t.relname, (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attnum = x.indkey[0]))
          IN (('Category','slug'),('Subcategory','slug'),('Product','slug'),('Invoice','number'),('CreditNote','number'))
  LOOP
    EXECUTE format('DROP INDEX %I', r.idx);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Category_tenantId_slug_key" ON "Category" ("tenantId", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "Subcategory_tenantId_slug_key" ON "Subcategory" ("tenantId", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "Product_tenantId_slug_key" ON "Product" ("tenantId", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_tenantId_number_key" ON "Invoice" ("tenantId", "number");
CREATE UNIQUE INDEX IF NOT EXISTS "CreditNote_tenantId_number_key" ON "CreditNote" ("tenantId", "number");

-- Composite primary keys: settings per (tenant, key); counters per (tenant, kind, fy).
DO $$
DECLARE pkname text;
BEGIN
  SELECT c.conname INTO pkname FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
   WHERE t.relname = 'AppSetting' AND c.contype = 'p' AND array_length(c.conkey, 1) = 1;
  IF pkname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE "AppSetting" DROP CONSTRAINT %I', pkname);
    ALTER TABLE "AppSetting" ADD PRIMARY KEY ("tenantId", "key");
  END IF;

  SELECT c.conname INTO pkname FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
   WHERE t.relname = 'InvoiceCounter' AND c.contype = 'p' AND array_length(c.conkey, 1) = 2;
  IF pkname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE "InvoiceCounter" DROP CONSTRAINT %I', pkname);
    ALTER TABLE "InvoiceCounter" ADD PRIMARY KEY ("tenantId", "kind", "fy");
  END IF;
END $$;
