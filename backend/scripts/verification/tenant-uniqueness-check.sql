-- Run after saas-03-per-tenant-uniqueness.sql.

-- 1. Remaining single-column unique constraints on the per-tenant columns (expect 0 rows).
SELECT t.relname AS "table", c.conname
FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
WHERE c.contype = 'u' AND array_length(c.conkey, 1) = 1
  AND (t.relname, (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attnum = c.conkey[1]))
      IN (('Category','slug'),('Subcategory','slug'),('Product','slug'),('Invoice','number'),('CreditNote','number'));

-- 2. The new per-tenant unique indexes exist (expect 5 rows).
SELECT indexname FROM pg_indexes WHERE indexname IN
 ('Category_tenantId_slug_key','Subcategory_tenantId_slug_key','Product_tenantId_slug_key','Invoice_tenantId_number_key','CreditNote_tenantId_number_key');

-- 3. Primary keys now include the tenant (expect AppSetting 2 columns, InvoiceCounter 3).
SELECT t.relname, array_length(c.conkey, 1) AS "pkColumns"
FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
WHERE c.contype = 'p' AND t.relname IN ('AppSetting', 'InvoiceCounter') ORDER BY 1;

-- 4. Tenant 1's invoice counters are unchanged (compare with the pre-migration values).
SELECT "kind", "fy", "last" FROM "InvoiceCounter" ORDER BY 1, 2;
