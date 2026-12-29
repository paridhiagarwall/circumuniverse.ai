# Vercel preview guide

This procedure ran first on 29 December 2026. The [report](../qa/VERCEL_TEST_REPORT.md) has the results. It needs the owner's approval, a database from [the migration plan](../database/SUPABASE_MIGRATION_PLAN.md), and the settings in [the environment list](ENVIRONMENT_CONFIGURATION.md).

The present plan is Hobby. Use it for a private, non-commercial test only.

1. Confirm the signed-in account with `vercel whoami`. Do not use the `sne-platform`, `signal-prompt` or `paridhi-agarwal` projects.
2. Create one project named `circumuniverse-growth` with the root directory `growth`. Do not connect Git deployment. `growth/vercel.json` turns it off.
3. Add the preview settings. Mark every password and secret as sensitive. Never use a name that begins with `VITE_`.
4. Turn on deployment protection, so that only the team can open the preview.
5. Run `vercel build`, and check the output for secrets and source maps.
6. Run `vercel deploy --prebuilt --target=preview` without `--prod`. Then run `vercel inspect` on the new address and read the target. The first deployment of a new project became a production deployment.
7. Set `GROWTH_HOST` to the address that Vercel gives, and deploy once more. The server refuses every other host name.

## Smoke tests

|Check|Expected|
|---|---|
|`/health`|200, database reachable|
|`/`, `/pricing/`, `/app/`, and a reload on each|200 with the security headers|
|`/v1/state` from another origin|Refused|
|Sign in, reload, sign out|The cookie is Secure and HttpOnly. The session ends|
|A synthetic inquiry between two businesses|Visible to both, hidden from a third|
|`/jobs/run` with and without the bearer secret|200 and refused|
|`/webhooks/razorpay` with a wrong signature|400|
|Response headers|`noindex` is present|

Record the address, commit, time and each result in `docs/qa/VERCEL_TEST_REPORT.md`. Undo with [the rollback plan](ROLLBACK_PLAN.md): remove the preview deployment, then the database roles' access.

A production release needs the Pro plan, approved policies, backups, and separate approval. The server refuses production mode until that code is changed in a reviewed release.
