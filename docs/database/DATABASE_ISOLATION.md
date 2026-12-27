# Database isolation

|Boundary|Control|Local evidence|
|---|---|---|
|One business from another|Row security on every private table. SQL derives the organization from the session|`isolation.sql`, `flow.js`, each scenario test|
|One member's role from another|`actor_role()` and `staff_can()` in policies and functions|`isolation.sql`, `auth-db-check.sql`|
|One request from the next on a shared connection|Settings are local to the transaction|`hosted-drill.sh`, 120 mixed requests|
|The API from passwords and factors|`growth_auth` reads them. `growth_runtime` cannot|`auth-db-check.sql`|
|The API from paid access|`growth_payments` and named functions change plans. `growth_runtime` cannot|`provider-drill.sh`|
|Scheduled work from everything else|`growth_worker` runs named functions only|`hosted-drill.sh`|
|Growth from the legacy application|Separate schema and roles|Not tested on a hosted project|
|CircumUniverse from Signal Prompt|Every payment object must match a stored Growth intent|`provider-scenario.js`|

A database owner or a role with BYPASSRLS defeats these controls. Use the owner for migrations only.

Functions with `security definer` run with the owner's rights. Each one fixes its search path, checks the caller and is revoked from public. Review every new one.
