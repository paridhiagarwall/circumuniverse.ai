# Build or buy: engagement, analytics and admin tools

Checked on 27 December 2026 against vendor pages and license files. Prices change. The scores are engineering judgment, not measurements.

## Decision

Build the admin console, product events, Customer 360, segments, onboarding, in-app messages and a small journey engine inside the Growth application. Use a provider only to deliver email or WhatsApp, and only after approval.

The main reason is data. Every one of these features reads organizations, listings, quotations and plans that already live in one PostgreSQL database with row security. An external tool needs a second copy of that data, a sync job and its own access rules. The second reason is hosting. All open-source servers below need a machine that is always on, and the budget has none.

Building is not free. It costs engineering time and leaves the team to maintain it. The scope is therefore small: in-app channels, rule-based segments and no message design suite.

## Weighted comparison

Scores run from 1 (poor) to 5 (good) for this product at pilot size.

|Criterion|Weight|Native|Self-hosted open source|Commercial service|
|---|---|---|---|---|
|Cash cost within ₹0|25|5|2|2|
|Tenant isolation and data ownership|20|5|3|2|
|Fit with marketplace records|20|5|2|2|
|Speed to first use|10|2|3|4|
|Breadth of features|10|2|4|5|
|Maintenance|10|2|2|4|
|Freedom to leave|5|5|4|2|
|Weighted total of 5|100|4.10|2.60|2.70|

If the cost limit goes away, the native score for that row falls to about 3, the commercial score rises to about 3, and native still leads. If the team later needs campaigns on several paid channels at volume, feature breadth and maintenance matter more. Compare again then.

## Open-source options

|Tool|License|Why it is not used now|
|---|---|---|
|PostHog, Novu, Chatwoot, GrowthBook, Activepieces|MIT, except their enterprise folders|Need an always-on server and a second copy of customer data|
|Mautic|GPLv3|PHP server, aimed at email marketing|
|Metabase, Unleash|AGPL|Server required. Changes offered over a network must be published|
|Apache Superset, Appsmith, Node-RED|Apache-2.0|Server required. Broad database access works against row security|
|Budibase|GPLv3 and BSL parts|Server required, mixed license|
|n8n|Sustainable Use License|Internal use only. It cannot be part of what customers use|
|React Admin, Refine|MIT|Good libraries. They would add a second interface system beside the present one|
|React Flow (`@xyflow/react`)|MIT|Used, for the journey canvas only|

## Commercial options

|Tool|Published entry price|
|---|---|
|Customer.io|Free to 250 profiles. The premium plan is $1,000 a month|
|Mixpanel|Free to 1 million events a month|
|Amplitude|Free to 2 million events a month|
|Userpilot|From $299 a month|
|Appcues|From $9,000 a year|
|CleverTap|₹8,000 a month list price, ₹2,000 as an offer|
|Pendo|Free to 500 monthly users, then by quote|
|WebEngage, Braze|By quote|
|MoEngage|Not confirmed|

Mixpanel and Amplitude cost nothing at pilot volume. They remain a fallback for behavior analytics if native reports prove too weak. They would need a privacy review first, because events would leave the product.

## Review again when

- More than 5,000 active organizations make the engine or the reports slow.
- Marketing needs external channels with templates, testing and deliverability tools.
- Maintenance of these modules takes more than a fifth of engineering time.
