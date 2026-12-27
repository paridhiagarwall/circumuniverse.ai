# Super Admin console

## Problem

Staff must verify businesses, help customers, watch billing and stop abuse. Before Phase 3 one `admin` role held every right and could suspend a business alone. That does not scale to a team, and one stolen account could do anything.

## Users

Eleven staff roles share the console. [The permission matrix](../security/ADMIN_PERMISSION_MATRIX.csv) lists what each role can call. A test fails when the file and the database differ.

## Requirements

|ID|Requirement|Status|Proof|
|---|---|---|---|
|SA-01|Each command checks a named permission in the API and again in SQL|Verified locally|`console-scenario.js`: every command for every role, and direct SQL|
|SA-02|Every staff role needs an authenticator. A new colleague sets one up at the first sign-in|Verified locally|`console-scenario.js`, `mfa-journey.mjs`|
|SA-03|Two different people agree on suspension, restoration, role changes, refund decisions by finance, and invitations to roles that approve or manage staff|Verified locally|`console-scenario.js`|
|SA-04|One administrator always remains. A removed approver still counts for seven days|Verified locally|`console-scenario.js`|
|SA-05|Account search masks email addresses without `customers.read`. Each account view is recorded|Verified locally|`console-scenario.js`|
|SA-06|Customers open support tickets in every account status. Staff notes never reach them|Verified locally|`console-scenario.js`|
|SA-07|Feature flags target an environment, organization, role or percentage, and have an emergency stop|Verified locally|`console-scenario.js`|
|SA-08|Overview and system health show stored counts only|Verified locally|`console-scenario.js`|
|SA-09|Recover an account after a lost authenticator. Give a reason for a suspension or a hidden product. Export and closure requests|See CU-ADM-002 in [the task list](../agent-team/TASK_DEPENDENCIES.md)||

## Out of scope

Staff cannot sign in as a customer, send money, or edit a customer's records. There is no single sign-on, IP allow-list or outside ticket tool.

## Limits

- An approver who works with a second person can still misuse the console. The audit log shows it afterwards.
- `finance` prepares refund decisions, but money moves only in the provider dashboard.
- No person has tried the console in real support work.

## Open decisions for the owner

Who holds the first two approver accounts, how long audit records stay, and the target reply time for tickets.
