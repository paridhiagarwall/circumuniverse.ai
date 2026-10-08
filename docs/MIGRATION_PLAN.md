# Migration plan: SNE Platform to multi-tenant CircumUniverse

Status: the migration scripts and rehearsal tooling exist and were run against a legacy-schema copy (see "What was actually run"). **Production has not been migrated.** Only the owner runs the production steps.

## What changes in the database

All changes are additive and idempotent, applied by the existing runner (`npm run migrate`), in filename order:

| Script | What it does |
|---|---|
| `saas-01-tenant-foundation.sql` | `Tenant` table; Tenant 1 (id `00000000-0000-0000-0000-000000000001`); `tenantId NOT NULL DEFAULT Tenant 1` plus index on the 25 tenant-owned tables. `ADD COLUMN ... DEFAULT` fills every existing row with Tenant 1 in one metadata-only step. |
| `saas-02-tenant-membership.sql` | `TenantMembership`; every user gets a membership in Tenant 1 (`admin` users become `admin`, the earliest becomes `owner`; others `customer`). `User.role` is untouched. |
| `saas-03-per-tenant-uniqueness.sql` | Slugs, invoice and credit-note numbers become unique per tenant; `AppSetting` and `InvoiceCounter` get composite primary keys including the tenant. Old single-column constraints are found by what they cover, not by name. Tenant 1's invoice sequence continues unchanged. |
| `saas-04-plans-subscriptions.sql` | `Plan`, `Subscription`, `UsageRecord`, `BillingEvent`; default plans (placeholder sizes, no prices); Tenant 1 on the unlimited `internal` plan. |
| `saas-05-support-access.sql` | `SupportAccessGrant`; platform-wide audit rows may have no tenant. |
| `saas-06-payments.sql` | `Payment` (unique per tenant, provider, payment id). |
| `saas-07-customer-prices.sql` | `CustomerPrice`. |
| `saas-08-suppliers-profiles-attributes.sql` | `Supplier`, `SupplierProduct`, `CustomerProfile`, `ProductAttributeDefinition`, `ProductAttributeValue`. |
| `saas-11-custom-roles.sql` | `TenantRole` (name, permission list) and `TenantMembership.roleId`. Additive; smoke-tested twice on a scratch Postgres. Must be applied BEFORE the code that reads `roleId` is deployed. |
| `saas-10-customer-groups.sql` | `CustomerGroup` (name, discount percent 0 to 50) and `CustomerProfile.groupId`. Smoke-tested twice on a scratch Postgres, CHECK constraint confirmed. |
| `saas-09-tenant-brand.sql` | `Tenant.brand` JSONB (storefront tagline, colour, logo). Smoke-tested twice on a scratch Postgres. |

The earlier `add-*.sql` scripts are also pending on a database that never used the runner; they are idempotent, so running them is safe (the rehearsal applies all of them).

## Why the order matters

The new application code reads `tenantId` on every tenant-owned table. If it starts against an unmigrated database it refuses to boot (`assertTenantSchema`) with the fix in the message, so the previous healthy deploy keeps serving. The previous release never writes `tenantId`; the column default gives such rows Tenant 1, so **migrating first is safe for the currently deployed code**. Therefore: migrate, then deploy.

## Production runbook (owner runs these)

1. **Backup.** Trigger the "Database backup" workflow (Actions tab, Run workflow) and confirm it succeeded; also take a manual dump: `pg_dump --format=custom "$PROD_DATABASE_URL" -f prod-before.dump`.
2. **Rehearse on a copy.** `cd backend && SOURCE_DATABASE_URL="$PROD_DATABASE_URL" ./scripts/rehearse-tenant-migration.sh`. It only reads production. Proceed only on `PASS`. Read the verification output it prints.
3. **Record counts.** Run `scripts/verification/tenant-foundation-check.sql` section 3 on production (row counts) and keep the output.
4. **Migrate production.** `cd backend && DATABASE_URL="$PROD_DATABASE_URL" npm run migrate status`, then `npm run migrate apply --yes`. Expect `Pending (0)` afterwards.
5. **Verify production.** Run every file in `scripts/verification/` against production; compare row counts with step 3; confirm 0 users without a membership, 1 owner, `Subscription` internal/active for Tenant 1, and that the invoice counters equal the pre-migration values.
6. **Set environment variables on Render** (new code needs them): `APP_ENCRYPTION_KEY` (32 random bytes, keep forever), `PLATFORM_ADMIN_EMAILS`, and `RAZORPAY_WEBHOOK_SECRET` if the original business will use the payment webhook. Do not set `ALLOW_SIMULATED_PAYMENTS`.
7. **Deploy.** Merge the integration branch to `main`. Watch the Render deploy log for `Server running on port`; a boot refusal means step 4 was incomplete.
8. **Smoke test** the live site: customer login, browse, add to cart, place an order, view an invoice, admin login (OTP), admin product edit, Hindi toggle.

## Rollback

- Before deploy (steps 1 to 6): nothing to undo; the added columns and tables are ignored by the current release.
- After deploy: redeploy the previous release (Render "Rollback" to the prior deploy). The previous code works against the migrated database because every addition is backward compatible (defaults, extra tables).
- Destructive clean-up (dropping `User.role`, removing the transitional Tenant 1 column default, dropping old constraints) is deliberately **not** part of this migration. Do it in a later release after a soak period.
- Restoring the pre-migration dump is the last resort and loses anything written since the backup.

## What was actually run (this repository, not production)

- Each script run in order on a Postgres built from the pre-change `schema.sql` with seeded rows, the idempotent ones twice: no errors.
- `rehearse-tenant-migration.sh` against a dump of such a database: **PASS** (all pre-existing scripts and all `saas-*` scripts applied through the real runner; row counts, tenant ownership, invoice counters and issued invoices unchanged; the app's boot check succeeded on the migrated copy). The same script was also run on a dump that was missing its base tables and correctly reported **FAIL**.
- **Not run:** anything against the real production database or a real production dump. Production-scale timing and lock behaviour are unknown (the column additions are metadata-only on current Postgres, but this has not been measured on the real tables).

## Known risks

1. A production database may contain constraints or data shapes the legacy schema does not (the scripts look constraints up by what they cover, but only the rehearsal on a real dump proves it).
2. Supabase pooler sessions: run migrations over a direct or session-mode connection, not a transaction-mode pooler, if a script fails oddly.
3. `APP_ENCRYPTION_KEY` loss makes stored payment secrets unrecoverable (businesses would re-enter them); back it up with the other secrets.
