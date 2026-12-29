# Release readiness

Three levels. A result on one level says nothing about the next one.

|Level|State|What is missing|
|---|---|---|
|1. Local use with synthetic data|Ready. See [the regression report](docs/qa/REGRESSION_REPORT.md)|A person's acceptance|
|2. Hosted preview, not commercial|Running since 29 December 2026 with synthetic data|Finish the checks that the [Vercel](docs/qa/VERCEL_TEST_REPORT.md) and [Supabase](docs/qa/SUPABASE_TEST_REPORT.md) reports list as not run|
|3. Commercial launch|Not ready|Everything in the table below|

## Before a hosted preview

1. The owner approves the push of `rebuild/growth` and the preview itself.
2. The owner chooses the database. The existing Supabase project belongs to the legacy application and has no backups. A separate free project is safer.
3. Run the migrations with a role that is not a superuser, then `isolation.sql`.
4. Check that `anon` and `authenticated` cannot read the `growth` schema.
5. Set the variables in [the environment page](docs/deployment/ENVIRONMENT_CONFIGURATION.md). Never use a `VITE_` name for a secret.
6. Confirm that the proxy overwrites `X-Forwarded-For`. The sign-in limits depend on it.
7. Use synthetic data only. Real payments stay off.

## Before a commercial launch

|Gate|State|
|---|---|
|Hosting|Vercel Hobby does not allow commercial use. See [costs](docs/strategy/INFRASTRUCTURE_COST_MODEL.md)|
|Payments|No Razorpay test key was used. The website is not approved for the shared account. Plan changes and cancellation at the provider (G-14) are not built|
|Prices|Starter, Enterprise and add-ons have no approved price. Trial length and refund policy need approval|
|Legal|[Drafts](docs/legal/DRAFT_POLICIES.md) only. A lawyer must approve them. The contracting company is not decided|
|Email|No SMTP account. Messages go to a local mailbox|
|Security|An agent reviewed the code. A person has not. A new account stays closed until its email is confirmed, so real sign-up needs a working SMTP account|
|Recovery|Restore works on this computer. No hosted backup exists|
|Scale|Search with 10,000 products takes about 70 ms in the database. Add a search index before that size|
|Accessibility|Automated and keyboard checks only. No test with a person who uses a screen reader|
|Demand|No interview, no paying customer, no measured demand|

Rollback: [plan](docs/deployment/ROLLBACK_PLAN.md).
