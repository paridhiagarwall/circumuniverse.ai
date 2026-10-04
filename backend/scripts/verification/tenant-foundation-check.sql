-- Run after saas-01-tenant-foundation.sql. Every query must return the stated result.

-- 1. Tenant 1 exists (expect 1 row).
SELECT id, slug, status FROM "Tenant" WHERE id = '00000000-0000-0000-0000-000000000001';

-- 2. No tenant-owned table has rows without a tenant or with an unknown tenant (expect all zeros).
SELECT 'Category' AS "table", count(*) AS "badRows" FROM "Category" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Subcategory' AS "table", count(*) AS "badRows" FROM "Subcategory" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Product' AS "table", count(*) AS "badRows" FROM "Product" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'ProductSpec' AS "table", count(*) AS "badRows" FROM "ProductSpec" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'ProductPriceTier' AS "table", count(*) AS "badRows" FROM "ProductPriceTier" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'ProductTax' AS "table", count(*) AS "badRows" FROM "ProductTax" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'ProductStock' AS "table", count(*) AS "badRows" FROM "ProductStock" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'StockMovement' AS "table", count(*) AS "badRows" FROM "StockMovement" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'CartItem' AS "table", count(*) AS "badRows" FROM "CartItem" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'WishlistItem' AS "table", count(*) AS "badRows" FROM "WishlistItem" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Review' AS "table", count(*) AS "badRows" FROM "Review" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'SavedAddress' AS "table", count(*) AS "badRows" FROM "SavedAddress" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Order' AS "table", count(*) AS "badRows" FROM "Order" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'OrderItem' AS "table", count(*) AS "badRows" FROM "OrderItem" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'OrderCharge' AS "table", count(*) AS "badRows" FROM "OrderCharge" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'OrderMessage' AS "table", count(*) AS "badRows" FROM "OrderMessage" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Timeline' AS "table", count(*) AS "badRows" FROM "Timeline" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Quotation' AS "table", count(*) AS "badRows" FROM "Quotation" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'Invoice' AS "table", count(*) AS "badRows" FROM "Invoice" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'CreditNote' AS "table", count(*) AS "badRows" FROM "CreditNote" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'InvoiceCounter' AS "table", count(*) AS "badRows" FROM "InvoiceCounter" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'AppSetting' AS "table", count(*) AS "badRows" FROM "AppSetting" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'AdminAuditLog' AS "table", count(*) AS "badRows" FROM "AdminAuditLog" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'CircumlyFeedback' AS "table", count(*) AS "badRows" FROM "CircumlyFeedback" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL
UNION ALL
SELECT 'PushSubscription' AS "table", count(*) AS "badRows" FROM "PushSubscription" x LEFT JOIN "Tenant" tn ON tn."id" = x."tenantId" WHERE tn."id" IS NULL;

-- 3. Row counts per table for comparison with the pre-migration counts (record both).
SELECT 'Category' AS "table", count(*) AS "rows" FROM "Category"
UNION ALL
SELECT 'Subcategory' AS "table", count(*) AS "rows" FROM "Subcategory"
UNION ALL
SELECT 'Product' AS "table", count(*) AS "rows" FROM "Product"
UNION ALL
SELECT 'ProductSpec' AS "table", count(*) AS "rows" FROM "ProductSpec"
UNION ALL
SELECT 'ProductPriceTier' AS "table", count(*) AS "rows" FROM "ProductPriceTier"
UNION ALL
SELECT 'ProductTax' AS "table", count(*) AS "rows" FROM "ProductTax"
UNION ALL
SELECT 'ProductStock' AS "table", count(*) AS "rows" FROM "ProductStock"
UNION ALL
SELECT 'StockMovement' AS "table", count(*) AS "rows" FROM "StockMovement"
UNION ALL
SELECT 'CartItem' AS "table", count(*) AS "rows" FROM "CartItem"
UNION ALL
SELECT 'WishlistItem' AS "table", count(*) AS "rows" FROM "WishlistItem"
UNION ALL
SELECT 'Review' AS "table", count(*) AS "rows" FROM "Review"
UNION ALL
SELECT 'SavedAddress' AS "table", count(*) AS "rows" FROM "SavedAddress"
UNION ALL
SELECT 'Order' AS "table", count(*) AS "rows" FROM "Order"
UNION ALL
SELECT 'OrderItem' AS "table", count(*) AS "rows" FROM "OrderItem"
UNION ALL
SELECT 'OrderCharge' AS "table", count(*) AS "rows" FROM "OrderCharge"
UNION ALL
SELECT 'OrderMessage' AS "table", count(*) AS "rows" FROM "OrderMessage"
UNION ALL
SELECT 'Timeline' AS "table", count(*) AS "rows" FROM "Timeline"
UNION ALL
SELECT 'Quotation' AS "table", count(*) AS "rows" FROM "Quotation"
UNION ALL
SELECT 'Invoice' AS "table", count(*) AS "rows" FROM "Invoice"
UNION ALL
SELECT 'CreditNote' AS "table", count(*) AS "rows" FROM "CreditNote"
UNION ALL
SELECT 'InvoiceCounter' AS "table", count(*) AS "rows" FROM "InvoiceCounter"
UNION ALL
SELECT 'AppSetting' AS "table", count(*) AS "rows" FROM "AppSetting"
UNION ALL
SELECT 'AdminAuditLog' AS "table", count(*) AS "rows" FROM "AdminAuditLog"
UNION ALL
SELECT 'CircumlyFeedback' AS "table", count(*) AS "rows" FROM "CircumlyFeedback"
UNION ALL
SELECT 'PushSubscription' AS "table", count(*) AS "rows" FROM "PushSubscription";
