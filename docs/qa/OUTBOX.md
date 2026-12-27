# Private local mailbox outbox

Implemented in `backend/growth/outbox.js`, `outbox-worker.js`, `outbox-check.js` and migration `008.sql`. The identity and team handlers now enqueue inside their transactions. The native launcher and Compose start a restricted delivery worker. No network sends.

## Integration

Apply `008.sql` after `007.sql` using the isolated Growth migration account. Add it to the migration launcher when integrating. Provision a distinct private password for `growth_delivery` outside source control, and restrict database connection access to the isolated Growth database. Do not grant role membership or other table privileges to this login. The migration creates a LOGIN with NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT and NOBYPASSRLS. It grants schema usage and outbox SELECT/DELETE plus UPDATE of retry fields only; no member/session access or outbox INSERT. The migration rejects unsafe preexisting role attributes and any membership involving growth_delivery, rather than altering existing role attributes. Use a fresh dedicated role; externally assigned object privileges need separate review.

Replace each `afterCommit` mailbox callback with an awaited enqueue **inside the same transaction** as the token digest/state change:

```js
import { enqueue } from './outbox.js';
await enqueue(rows, { email, token }, { email }); // recovery, growth.email set locally
await enqueue(rows, { email, token, purpose: 'confirm' }, { member: me.id });
await enqueue(rows, { email, token, purpose: 'invite' }, { member: me.id });
```

`rows(sql, ...parameters)` must use the caller's transaction client, not a pool query. Generate the token at the existing call site, persist only its digest in identity tables, and never include it in the API response. `enqueue` returns undefined, checks mailbox availability and validates scope, and performs only an encrypted database INSERT. A rollback discards the outbox row with the identity state. Do not catch enqueue failures and commit identity changes. Remove the old filesystem callbacks after integration.

Scope `{ member: id }` identifies the authenticated initiator, including an owner inviting another email address. It does not require the destination to be that member. Scope `{ email }` is only for recovery: the INSERT policy requires an existing enabled member matching transaction-local `growth.email`. Member scope requires the current session-derived member and enabled status. Runtime has INSERT on explicit payload columns only, no SELECT/UPDATE/DELETE, no RETURNING or control over expiry/retries. Email recovery scope is database metadata; the complete message, including its token, is encrypted.

## Worker

Run a single bounded batch periodically using dedicated PG* connection settings (no DATABASE_URL or PGSERVICE):

```sh
NODE_ENV=development PGUSER=growth_delivery node backend/growth/outbox-worker.js
```

Supply private PGHOST/PGPORT/PGDATABASE/PGPASSWORD or a protected password file, `GROWTH_MAILBOX`, and the same `GROWTH_MFA_SECRET` as the app. The mailbox must already exist with mode 0700, owned by the process user, at an absolute path below the system temporary directory. Only development/test is accepted. The outbox independently applies the identity mailbox validator’s rules, avoiding an import cycle when identity imports enqueue.

Use the same OS identity for the app/mailbox worker. One-shot is the default; each invocation closes its pool. For a recurring local worker, append `--watch`: it waits 500 ms between completed batches, retries batch failures with a generic error, and handles SIGTERM/SIGINT by interrupting the idle wait or finishing the active batch before closing the pool. Batches never overlap. Shutdown duration can include the configured database timeouts and filesystem I/O. The worker checks its database role before accessing the outbox and logs counts only. Authentication, directory or connection failures exit unsuccessfully without logging payloads.

A batch locks at most 25 eligible rows using FOR UPDATE SKIP LOCKED. Delivery failures increment attempts, with exponential waits starting at 30 seconds and a maximum of five attempts; exhausted ciphertext remains only until expiry. No failure detail or plaintext message is stored in the database. Successful delivery deletes the entire row, including ciphertext. A shared MFA secret is expanded with HKDF-SHA256 and a distinct `growth:private-local-outbox:v1` domain for AES-256-GCM. Each message has a fresh 96-bit nonce; row ID and recipient scope are authenticated. The source secret and derived key are never stored in the database or mailbox. Keep the key stable through the pending retention window; changing it makes existing messages undeliverable.

Publication uses a mode-0600 exclusive temporary file, file sync, atomic exclusive hard-link publication to `outbox-<uuid>.json`, and directory sync. The temporary name is removed afterward. A retry finding that filename accepts only an exact byte match in an owned regular mode-0600 file opened without following symlinks; otherwise it records a failed attempt without overwriting it. This handles a crash after publication but before database commit. Keep app and worker access to this private directory trusted: portable path-based directory validation cannot prevent an owner deliberately replacing directories during delivery.

Rows expire one day after enqueue. Each worker invocation purges expired rows and outbox-owned final/temporary files whose modification time is at least one day old. Expiry cleanup requires the scheduled worker to run; it is not a background database TTL. Delivered local files contain plaintext tokens as intended for this private synthetic mailbox. Their one-day retention starts at file creation; token validity remains governed by existing identity expiry checks. Existing non-outbox mailbox filenames are untouched.

## Verification

Run `node --test backend/growth/outbox-check.js` from the repository root. Unit checks use a disposable private temporary directory and a fake transaction client, without a database, external credentials or sends. Covered: ciphertext hides the token, undefined enqueue return, no enqueue filesystem write, insert failure propagation, ambiguous-scope denial, crash-before-commit replay without duplicate files, payload decryption, authenticated tampering failure and retry scheduling, batch/attempt bounds, completed-row deletion, expired-file cleanup and directory-mode denial.

Worker unit checks additionally cover one-shot default, generic errors without token output, count-only reports, 500 ms recurrence, retry after a failed batch, active-batch shutdown and interrupted idle wait. Result: 4/4 passing locally. Local migration, direct restricted-role policy checks, HTTP recovery, invitations and a running worker passed. Unit tests cover rollback and crash replay. Full hosted Compose verification is tracked in the pull request. Integration verification should check runtime denial of SELECT/UPDATE/DELETE and foreign-member/mismatched-email inserts; permitted own-member/recovery inserts; transaction rollback; delivery-role denial on members/sessions; and concurrent workers against disposable synthetic data. The old afterCommit filesystem paths were removed. Local direct policy and HTTP checks passed; hosted checks cover the final integration.
