-- Run after saas-02-tenant-membership.sql.

-- 1. Users without any membership (expect 0).
SELECT count(*) AS "usersWithoutMembership" FROM "User" u
WHERE NOT EXISTS (SELECT 1 FROM "TenantMembership" m WHERE m."userId" = u."id");

-- 2. Tenant 1 has an owner (expect 1 or more).
SELECT count(*) AS "owners" FROM "TenantMembership" WHERE "tenantId" = '00000000-0000-0000-0000-000000000001' AND "role" = 'owner';

-- 3. Memberships by role, to compare with User.role counts (admins = owner + admin).
SELECT "role", count(*) FROM "TenantMembership" GROUP BY "role" ORDER BY 1;
SELECT "role", count(*) FROM "User" GROUP BY "role" ORDER BY 1;
