# Environment settings

The template is `growth/.env.example`. `backend/growth/runtime.js` checks the settings at startup and names each missing one. It never prints a value.

|Setting|Local|Preview|Purpose|
|---|---|---|---|
|`GROWTH_STAGE`|Empty|`preview`|Selects the safety rules|
|`GROWTH_HOST`|Empty|Required|The only accepted host name|
|`NODEJS_HELPERS`|Empty|`0`|Keeps the raw webhook body|
|`PGHOST`, `PGPORT`, `PGDATABASE`|Local server|Pooler host, 6543, `postgres`|Database address|
|`GROWTH_DB_TENANT`|Empty|Project reference|Part of the pooler user name|
|`GROWTH_DB_CA`|Empty|Required|Certificate check|
|`GROWTH_RUNTIME_PASSWORD`, `GROWTH_AUTH_PASSWORD`, `GROWTH_DELIVERY_PASSWORD`, `GROWTH_PAYMENTS_PASSWORD`, `GROWTH_WORKER_PASSWORD`|Generated|Secret|One for each database role|
|`GROWTH_MFA_SECRET`|Generated|Secret|Encrypts authenticator keys and queued mail. Losing it locks out every authenticator|
|`GROWTH_CRON_SECRET`|Optional|Secret|Protects `/jobs/run`|
|`GROWTH_PAYMENT_MODE`|`fixture`|`fixture`|Simulator. `razorpay_test` works only in local test and development mode|
|`RZP_*`|Empty|Empty|Test keys and plan identifiers. Live keys are rejected|
|`GROWTH_EMAIL_MODE`, `SMTP_*`, `GROWTH_SMTP_TEST_RECIPIENT`|Local mailbox|`smtp_test`|Sends only to the one test recipient|
|`GROWTH_SITE_URL`|Empty|Empty|Search engines may index the site only when this is set. Account emails then link to the right page|
|`DEMO_PASSWORD`, `GROWTH_DEMO_FACTORS`|Generated|Refused|Demo accounts are local only|

Use a different value for each secret and each environment. Store them in Vercel or in a private file outside the checkout. Rotate one role at a time: change the database password, change the setting, then redeploy.
