# Engagement architecture

The engagement platform runs inside the Growth database. It sends messages in the app only. No outside service is involved.

|Part|Where|
|---|---|
|Tables, rules, engine, seed templates|[028.sql](../../backend/growth/028.sql)|
|Commands|[engage.js](../../backend/growth/engage.js)|
|Schedule|`engagement` job in [jobs.js](../../backend/growth/jobs.js)|
|Pages|[engage.jsx](../../growth/workspace/engage.jsx) and `growth/workspace/engage/`|
|Test|[engage-scenario.js](../../backend/growth/engage-scenario.js)|

```mermaid
flowchart LR
 E[events and organizations] -->|database triggers| P[product_events]
 C[track_use] -->|allow-list| P
 P --> R[run_engagement]
 F[org_facts] --> S[Segments] --> R
 F --> R
 R --> N[notifications]
 R --> T[follow_ups for staff]
```

## Facts

`org_facts(org)` calculates all facts live for one organization. Nothing is cached. The health score starts at 100. Each deduction adds one plain reason.

|Cause|Deduction|
|---|---|
|No activity for `inactive_days`, or for `dormant_days`|20, or 40|
|Inquiries without a reply for more than `answer_hours`|10 each, at most 30|
|Onboarding below 100%|One fifth of the missing percent|
|Failed payment in grace, or a paid plan that ended|25|
|Supplier without a live listing|15|
|Suspended account|Score is 0|

Thresholds are rows in `engage_settings`. The deductions are in the function. A database operator changes settings with SQL. There is no page for them.

## Rules

A rule is JSON. A group is `{"all":[...]}` or `{"any":[...]}`. A condition is `{"field","op","value"}` or `{"event","op","days"}`. `rule_problem` refuses unknown fields, comparisons and keys. `rule_match` compares values. It builds no SQL and runs no code. Limits are five levels, 20 conditions in a group and 180 days.

## Access

|Permission|Allows|
|---|---|
|`customers.read`|Customers, follow-ups. Each detail view writes `customer_viewed` to the audit table|
|`engage.read`|Read segments, journeys, runs and versions|
|`engage.write`|Save segments and drafts, test, copy, pause, archive a draft|
|`engage.publish`|Publish, resume, archive a published journey|
|`analytics.read`|Analytics|

SQL checks each permission again. `growth_worker` can execute only `run_engagement`. Email addresses are masked in SQL before they leave the database.

## Limits

2,000 organizations took about 0.3 seconds for one rule on the development computer. Each segment or daily journey repeats that work, at most once in 15 minutes. Store facts in a table before the platform reaches tens of thousands of organizations.
