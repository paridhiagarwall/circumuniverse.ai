-- Run after saas-04-plans-subscriptions.sql.
-- 1. The four default plans exist (expect 4 or more rows).
SELECT "key", "active" FROM "Plan" ORDER BY 1;
-- 2. Tenant 1 has an unlimited internal subscription (expect 1 row: internal / active).
SELECT "planKey", "status" FROM "Subscription" WHERE "tenantId" = '00000000-0000-0000-0000-000000000001';
-- 3. Every tenant has exactly one subscription (expect 0 rows).
SELECT t."id" FROM "Tenant" t LEFT JOIN "Subscription" s ON s."tenantId" = t."id" WHERE s."id" IS NULL;
