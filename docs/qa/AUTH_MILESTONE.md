# Independent authentication verification

This milestone is reviewed in [PR #382](https://github.com/paridhiagarwall/circumuniverse.ai/pull/382). The final hosted checks and merge commit are recorded there.

## Permission boundary

Migration 009 creates growth_auth without superuser, bypass-RLS, role-management or role-membership authority. Password, session, recovery and enrollment operations use a separate pool and credential. Marketplace growth_runtime cannot read password hashes, modify members, insert/delete sessions, query reset/MFA records or invoke registration and invitation-acceptance functions. Its actor identity comes from a valid, non-disabled session even if caller-set actor/email/org/role hints disagree.

A narrow function handles logout using the current session digest. Pre-authentication operations still trust the growth_auth role and full application process. Keeping credentials separate limits a compromised marketplace database credential; it does not protect against full server compromise. Private local sockets trust the operating-system user and are for synthetic development only.

## Factors and recovery

Every account factor is generated independently. Current password proof and authenticator possession are required for enrollment and replacement. Stored factors use authenticated encryption bound to the account; only growth_auth can query their records. The local encryption master protects factors and has a separate derivation domain from queued messages. It no longer generates users' factor secrets.

Admin and advertising roles require MFA and cannot disable it. Other roles may enroll or disable after current password and factor proof. Ten recovery codes are displayed once; only their hashes persist and each code can be consumed once. Replacing a factor invalidates its old codes. Factor changes revoke existing sessions. Password reset retains the MFA requirement. Setup expires after ten minutes and proves the new factor before activation.

The browser keeps setup material and recovery codes in memory, clears them on navigation and sign-out, and does not put them in URLs or localStorage. It preserves recovery codes after enrollment revokes the session until the user acknowledges saving them. A stale navigation response initially redirected this acknowledgment back to Discover; passing the requested page into refresh fixed it and the complete browser journey passed.

## Verification executed locally

- Direct database isolation and auth-db-check.sql passed on a fresh PostgreSQL 17 fixture, including arbitrary actor hints, expired sessions, narrow logout, forbidden hash/member/session/reset operations, auth-only registration, invitation acceptance and outbox writes. Test data rolled back.
- Four readiness cases passed for password recovery, expiry, idempotency and private cursors.
- Twenty focused checks passed including HTTPS, outbox, feeds, billing and MFA. The selected billing/identity/TOTP/MFA coverage gate measured 98.87% lines and 92.09% branches. This is not whole-application coverage.
- Standard SHA-1 TOTP vectors from RFC 6238 and strict base32 roundtrip checks passed. Independent fixture secrets differ. They are written only to a separate private demo factor file, with no delivery-container mount.
- A coordinated two-connection probe reproduced a 40P01 deadlock between organization and member locks during audit writes. Marketplace locking now uses FOR NO KEY UPDATE, preserving same-organization serialization while permitting FK key-share checks. The new auth-concurrency.js regression passed with both writes succeeding and fixtures rolled back.
- The complete marketplace browser journey passed with independently provisioned demo platform factors.
- The new MFA browser journey passed with two unique accounts: enrollment, retained recovery codes, revoked session, successful recovery-code login, rejection on reuse, optional disable, independent pending setup and navigation clearing.
- Unit tests cover platform factor replacement, refusal to disable, replay, expired setup, changed password, account-bound ciphertext and old-factor/code revocation.
- The private restore drill passed with migrations through 010. The auth-upgrade drill passed: first application removed shared-key-era platform sessions, preserved the ordinary session, and replaying the full migration chain preserved a replacement platform session and restricted grants. It caught a historical member policy that could not accept a write predicate after being replaced by a SELECT-only policy; migration 005 now guards that reapplication.
- The Growth build, YAML parsing and staged secret scan passed. The final image retains the previously verified pinned base and scanner thresholds; hosted CI must verify this revision.

## Remaining release gates

External email delivery and identity-review procedures remain unverified. Production requires protected authentication/encryption credentials, independent review, a defined privileged operator recovery process, public-domain TLS, real provider test evidence, privacy/retention review and staging cutover/monitoring evidence. The two demo platform factor files are synthetic conveniences and must never become a production enrollment bypass. See [BLOCKERS.md](../../BLOCKERS.md).
