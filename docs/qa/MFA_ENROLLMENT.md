# Independent MFA enrollment

Implemented in `backend/growth/mfa.js`; schema in `backend/growth/010.sql` after SQL009. No new dependency. No production deployment or shared database execution was performed for this unit. Upgrade verification used a disposable local PostgreSQL cluster.

## Integration contract

- `verifyFactor(me, body, check, one)` is asynchronous. Admin and ads require an enabled factor; owner, buyer and sales without enrollment pass. Every enrolled account must supply `body.otp` (six decimal digits) or `body.recoveryCode` (24 lowercase hex characters). Pending enrollment alone does not satisfy platform MFA.
- `manageFactor({action, body, me, one, rows, check, str})` supports `mfa_start`, `mfa_enable`, `mfa_disable`, `mfa_status`. `str` is accepted for interface compatibility; validation uses body directly. `me` must be resolved by trusted authentication, never request JSON.
- Callbacks have existing SQL conventions: `one(sql, ...params)` returns the first row or undefined, and `rows(sql, ...params)` returns rows. All callbacks for an operation MUST share one authpool transaction using `growth_auth`. Member and factor row locks last until commit/rollback. Management reads the current member password hash, role and disabled status from the database.
- `check(false, status, message)` MUST throw. A failed consume (`UPDATE ... RETURNING` produces no row) invokes `check` with 401. Do not use a callback that merely returns false, swallow its error, or commit on failure. Roll back on every exception, including audit/session errors. Await verification before executing the protected action, and commit factor consumption with that action. Transaction rollback restores factor state, consumed recovery hashes, sessions and audit writes together. Row locks plus conditional updates prevent two committed uses of one OTP/recovery code.
- Set trusted actor context for the auth transaction. SQL009's `auth_audit_write` supports actor attribution after session deletion. No server-side duplicate MFA audit insertion is necessary: start, enable and disable insert `mfa_start`, `mfa_enable`, `mfa_disable`. Start writes its event when `rows` is supplied; enable/disable require `rows` for session revocation and events. Supply it for every management call.

`mfa_start` requires current password and, when already enabled, current factor proof. It returns `{secret, uri}` with a new 20-byte random base32 secret and standard SHA-1 / six-digit / 30-second otpauth URI. Pending setup lasts ten minutes. Starting again replaces only the pending secret; the enabled factor and its remaining recovery codes continue working until successful enable.

`mfa_enable` rechecks the current password and proves the pending secret via OTP before expiry. It atomically replaces the enabled factor, persists the proof's replay step, clears pending state, replaces recovery hashes, revokes all sessions and returns `{recoveryCodes}` exactly once. There are ten independently random 96-bit codes; only SHA-256 hashes are stored. A same-step proof cannot immediately be reused for login or another protected action.

`mfa_disable` rejects admin/ads even with correct proof. Other accounts need current password and current factor. It removes enabled/pending state and revokes all sessions, returning `{enabled:false,pending:false,required:false}`.

`mfa_status` is an authenticated read without password recheck and returns only `{enabled,pending,required}`. `required` is true for current database role admin/ads. Expired pending setup reports false; no secret, ciphertext, hash or code is returned. No runtime status function is needed when the authenticated authpool handler serves this action.

Platform rotation uses the existing `mfa_start` → `mfa_enable` sequence. Offer Rotate setup for enrolled accounts, including platform accounts. Collect current password plus current OTP/recovery to start; collect password plus the new authenticator OTP to enable. After enable, require login with a fresh OTP in the following step or a newly issued recovery code because sessions are revoked and the enrollment proof is consumed.

## Storage and demo provisioning

Secrets are independent random bytes, never derived from email or the master key. AES-256-GCM ciphertext includes a fresh nonce and tag; associated data binds ciphertext to member ID. The encryption key is HMAC-SHA256 of the hex `GROWTH_MFA_SECRET` with domain `growth:mfa:encryption:v1`. Missing/malformed master keys fail closed. Master-key replacement requires a separate decrypt/re-encrypt migration; do not silently rotate it.

`provisionFactor(one, me)` is bootstrap-only, inside a bootstrap/auth transaction. It returns `{secret}` in base32 for the seed caller's private factor-volume file. Existing enrolled secrets are returned unchanged, making repeated seeds stable. It never returns recovery codes or writes files. Do not expose this helper in HTTP routes or grant delivery access to the private file/volume. Delivery retains no factor-table grants.

SQL010 creates `mfa_factors` with forced RLS, permits all factor operations only to trusted `growth_auth`, and revokes runtime/public table access and legacy runtime `mfa_steps` access. Bootstrap uses its existing migration-owner authority. SQL009 must run first. SQL010 can be reapplied to its own schema: `CREATE TABLE IF NOT EXISTS`, `DROP POLICY IF EXISTS` followed by policy creation, and repeatable grants/revokes do not collide. It does not alter SQL009 policies or create a second status function. An isolated PostgreSQL upgrade/reapplication check passed (details below). An incompatible independently created table with the same name is not repaired automatically.

## Verification

Executed locally:

```
node --test backend/growth/mfa-check.js backend/growth/totp-check.js
```

Result: 6 tests passed (4 MFA units and 2 existing TOTP units). MFA units exercise ordinary/privileged missing-factor decisions, status privacy/required flag, password failure, changed-password recheck, encrypted random enrollment, pending expiry, invalid proofs, immediate persisted replay denial, single-use hashed recovery, enrolled-account factor requirements, privileged disable denial, ordinary disable/session revocation, audit actions, independent/idempotent demo provisioning, account-bound ciphertext, and platform rotation invalidating old factors and recovery codes.

The in-memory SQL adapter verifies module behavior; it does not prove PostgreSQL RLS, concurrent transactions or rollback. Integration owner must validate full runtime/authpool policies, overlapping proof consumes, rollback after failed session/audit writes, private demo-volume permissions and UI rotation against the isolated database. No commits or staging were performed for this unit.


## First-application upgrade and operator enrollment

Before creating `growth.mfa_factors`, SQL010 checks whether that relation is absent. Only in that first-application case, it deletes existing sessions belonging to members whose database role is `admin` or `ads`. This prevents privileged sessions established under the old shared-key scheme from retaining access after upgrade. Ordinary-account sessions are preserved. The check, deletion and table creation share the migration transaction, so failure rolls back the invalidation as well. A transaction advisory lock serializes concurrent SQL010 runners through first-application detection and commit.

Operators must arrange independent factor enrollment/provisioning for existing privileged accounts before they can log in again. Old shared-key codes are not accepted by the new module. The migration does not generate factors, recovery codes or an enrollment bypass; use the trusted provisioning flow and deliver enrollment material privately. Demo seed runs after migration and creates its new sessions/factors afterward, so the first-application invalidation does not affect those new sessions.

On a normal reapply, the factor table exists and no sessions are invalidated. New privileged sessions remain valid. Do not drop the factor table as routine maintenance: absence intentionally triggers the first-application safety behavior on the next SQL010 run.

Executed upgrade evidence: initialized a new disposable local PostgreSQL cluster, applied migrations 001–009, and inserted synthetic admin, ads and owner members with one session each. Applied SQL010 and asserted both privileged sessions were removed while the owner session remained. Asserted runtime has no SELECT/INSERT/UPDATE/DELETE factor-table privilege. Inserted fresh admin/ads sessions, reapplied SQL010, and asserted all three remaining sessions survived. All assertions passed; the cluster was stopped and its temporary directory removed. Only SQL010 and this document were changed for this upgrade follow-up.
