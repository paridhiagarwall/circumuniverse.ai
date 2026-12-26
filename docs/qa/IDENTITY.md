# Growth identity checks

Run `node --test backend/growth/identity-check.js` with synthetic data. The tests use a mocked clock, database doubles and a fresh private temporary mailbox. They leave synthetic messages in that temporary directory. They do not exercise HTTP or PostgreSQL.

## Integration contract

Apply `backend/growth/004.sql` after creating growth_runtime and the base tables. Use the same transaction and client for all steps. Auth needs member lookup and row locking, hash updates and session deletion across the target account. Verify any row policies permit those operations even before sign-in.

- Set GROWTH_MFA_SECRET to at least 32 random bytes encoded as hex. Keep it consistent across workers. Lock the login member with FOR UPDATE before password comparison to serialize login against reset. After successful comparison and before session creation call `await verifyMfa(me, body, check, one)`. Pass id, email and role from the database. The fourth argument persists the latest accepted step atomically. Omitting it limits replay protection to the current process and consumes the code even on rollback. Use one mode consistently.
- Admin and ads require a six-digit string in `otp`. Tests can call `otp(email)` locally with the same secret. The account key is HMAC-SHA256 over the UTF-8 string `growth:totp:` followed by the trimmed lowercase email. TOTP uses SHA-1 and 30-second steps. Only the current and previous steps qualify. Wait for the next step before a second login. Never expose the helper through HTTP.
- Before the session guard return `recovery({action, body, one, rows, check, str})` for recover and reset. Rate-limit both routes and login. In test or development set GROWTH_MAILBOX to an explicit absolute, private, process-owned directory (0700) below the system temporary directory or /tmp. Use a fresh trusted directory per run. No external delivery occurs.
- Recover accepts email and returns the same empty success for known and unknown addresses. Only known accounts produce a random 0600 JSON file containing email and token. Wait for HTTP success before reading it. A rollback can leave an unusable file. Only the latest committed token works for 15 minutes. Reset takes token and password, replaces the bcrypt hash and revokes all account sessions. MFA stays enabled.

## Pending integration evidence

On disposable PostgreSQL, race two logins with one code and two resets with one token. Expect one success in each pair. Check replay after worker restart, expiry, replacement, unrelated sessions, old password rejection and concurrent login revocation. Force rollback after token consumption and verify the previous password, sessions and token still work. Confirm a failed mailbox write rolls back issuance.

Production still needs independent authenticator enrollment and rotation, protected key storage, verified delivery, account enumeration timing mitigations, abuse controls and audit review. A shared launcher secret can derive every account code. Keep mailbox contents and keys out of logs and artifacts.
