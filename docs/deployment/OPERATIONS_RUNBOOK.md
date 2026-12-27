# Growth local operations

Confirm the [launch method](DEPLOYMENT_GUIDE.md), project, revision and port before acting. For Compose load the saved environment and dc helper, then check `dc ps`. For native use the launcher's actual URL and set DEMO_DIR to its printed private directory in a second shell.

## Login and recovery

Use the original DEMO_PASSWORD for seeded Compose accounts or the native pass file. A password reset supersedes that account's seed password. Check buyer@example.test first. For admin@example.test or ads@example.test generate a six-digit code privately for the exact email. Use only the matching command.

```sh
# Native
NODE_ENV=development GROWTH_MFA_SECRET="$(cat "${DEMO_DIR:?}/mfa")" node backend/growth/demo-otp.js admin@example.test
# Compose
dc exec -T app node backend/growth/demo-otp.js admin@example.test
```

A successful login consumes that account's time step. Wait for a new 30-second window before retrying. Check clock skew and the matching MFA secret. Local code generation demonstrates the login flow only.

Recovery sends no email. Inspect the latest matching JSON privately in `$DEMO_DIR/mail` or inside the app container at /tmp/growth-mailbox. Use `dc exec app sh` for private inspection. The directory must be owned by the server user with mode 0700 under the temporary root. Files use 0600. A new request supersedes the prior token. Tokens expire after 15 minutes and successful reset invalidates existing sessions. Container replacement can lose mail. Request a fresh token when needed. Never share codes, tokens, credentials, cookies or unredacted traces.

## Triage

- Health should return HTTP 200 and `{"ok":true}`. It queries organizations. Verify login and tenant isolation separately. Compose probes every five seconds with twelve retries. No external alerting is configured.
- For database failures check disk space and the native database.log or `dc logs --timestamps --tail 100 app db` privately. Check `dc exec -T db psql -X -c 'select current_database(), current_user'` for the bootstrap connection. Editing an env file cannot rotate existing database passwords.
- For startup failures verify development mode, database growth, a 64-hex-character MFA secret, completed provisioning and growth_runtime without superuser or BYPASSRLS. Never disable row-level security (RLS). Missing tables or failed migrations require investigation on fresh storage.
- For unexpected tenant visibility, repeated errors or credential exposure, suspend use of the affected instance, retain sanitized timestamps and evidence, and follow [rollback](ROLLBACK_PLAN.md). Treat exposed credentials as compromised. Do not touch unrelated demos.

## Release decision

Hold production. On one clean revision require recorded image identity, dependency and secret reviews, isolated bootstrap, RLS denials, API flows, identity and billing coverage, accessibility and browser journeys, plus a [verified recovery](BACKUP_AND_RESTORE.md). Use the [workflow](../../.github/workflows/growth.yml) on disposable fixtures only. Tests write data. Coverage thresholds for selected modules do not measure the whole app.

Track remaining [release gates](../../BLOCKERS.md) and [backlog](../../TASKS.md) against fresh evidence. Require independent security and compliance review, verified business identity and consent, production authentication and recovery, provider settlement and financial controls, resilience tests, isolated secrets and storage, monitored backups, alerts and rehearsed rollback. Local simulations cannot establish commercial demand or authorize outreach, spending or deployment.

## Queued account messages

The migration creates growth_delivery with only outbox read, delete and retry-update privileges. The native launcher starts its worker; Compose starts the delivery service and shares its private mailbox volume with the app. For a local synthetic instance, inspect worker count logs and database-owner queries for rows with attempts=5 or overdue next_attempt. A stopped worker preserves encrypted jobs for up to a day. Restart the worker with the same secret, storage and restricted identity. Request a replacement token if the token itself expired. No external email is sent.

Successful jobs are deleted after exclusive file publication. File names are stable per job so a crash after writing but before committing can be retried without duplicate files. Failures retry with exponential delays and stop after five attempts. Expired database rows and delivered files are cleaned by the active worker. Backups need the matching encryption secret. Rotating the shared local secret while jobs remain will prevent decryption, so drain or expire pending jobs first.

Recent recovery requests preserve an already-issued reset token for one minute to reduce repeated invalidation. The HTTP response remains generic for known and unknown addresses.
