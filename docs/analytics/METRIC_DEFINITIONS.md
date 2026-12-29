# Growth metric definitions

These are definitions for analysis, not measured results. Use [event joins](EVENT_TRACKING_PLAN.md) and committed growth tables in one consistent snapshot. Report UTC half-open periods [start, end), as-of time, sample size and missing coverage. Count distinct entities before joining one-to-many tables. Return unavailable for missing instrumentation or zero denominators. Keep synthetic runs isolated. No seed flag exists. The staff Analytics page counts the seeded companies of a demo database like any other. Use integer INR sums and decimal division for ratios.

## Proposed North Star

Weekly distinct buyer–supplier organization pairs with an accepted quotation backed by an order. Count each pair once per UTC Monday week. Acceptance is reciprocal evidence of commercial intent, stronger than a unilateral qualification flag. It misses off-platform deals and repeat volume and proves neither delivery nor payment. Compare against repeat orders, qualified inquiry pairs, quote coverage and supplier concentration before adopting it. Exclude self-dealing and known test traffic in any future live dataset.

~~~sql
SELECT date_trunc('week', o.created AT TIME ZONE 'UTC') AS week_utc,
       count(DISTINCT (r.buyer, q.supplier)) AS ordered_pairs
FROM growth.orders o
JOIN growth.requests r ON r.id = o.request
JOIN growth.quotes q ON q.id = o.quote AND q.request = r.id
WHERE o.created >= $1 AND o.created < $2 AND r.buyer <> q.supplier
GROUP BY 1 ORDER BY 1;
~~~

Bind timestamptz boundaries. Missing weeks require a calendar and coverage check before reporting zero.

## Business measures

|Area|Definition and limits|
|---|---|
|Acquisition and referral|Distinct organizations created by kind and registration cohort. Registration is not activation. Referral conversion would divide referred activated orgs by distinct redeemed referred orgs. No referral or acquisition channel data.|
|Engagement|Weekly active buyers are distinct acting buyer orgs with lead_created, rfq_created or quotation_accepted. Active suppliers use product_published, lead_qualified or quotation_submitted. Count actions per active org separately.|
|Supplier performance|By listing and category count distinct leads, qualified leads and qualified share. Split campaign-linked vs unlinked, never assume organic. Count distinct quotes by supplier and accepted quotes / submitted quotes for mature cohorts. Product views are counted in `product_events` since Phase 3. Product-level orders are unavailable.|
|Buyer workload|Open requests by buyer, distinct received quotes and open requests with at least one unexpired quote awaiting decision. Order history and ordered expenditure use accepted quote totals once per order. Settlement is absent.|
|Liquidity and quality|RFQ coverage, offers per RFQ including zeros, time to first offer and order conversion per [funnel](FUNNEL_ANALYSIS.md). Qualification is supplier-reported. No recipient exposure denominator for individual supplier response rates. Denials are access signals only. Disputes and confirmed fraud unavailable.|
|GMV and revenue|Sum quotes.total joined via orders.quote by order creation date for booked GMV and supplier booked value. No realized revenue, refunds, payment capture or fulfillment evidence.|
|Membership|Visible listings / effective plan cap from db.js. Simulated MRR sums monthly plan amounts across unexpired paid supplier orgs. ARR = 12 × MRR. Simulated churn = opening paid orgs no longer paid at month end / opening paid orgs. Requires boundary snapshots or reconstructed terms including silent expiry. Failed and cancelled payments are not receipts. No renewal ledger.|

## Staff Analytics page

`engagement_metrics(7, 30 or 90)` in `028.sql` calculates these values live. Days follow Asia/Kolkata, unlike the UTC queries above. Platform staff are excluded.

|Measure|Exact rule|Not counted|
|---|---|---|
|Registered, verified, activated|Companies created in the period. Verified includes companies suspended later. A supplier is activated by its first listing, a buyer by its first inquiry or request|Activation before verification|
|Active people, for a day, 7 and 30 days|Distinct members with a recorded action or a workspace event|Refused actions, visitors without an account|
|Weekly cohorts|Companies by week of creation, and how many had activity in each later week|Weeks older than 50|
|Requests, quoted, ordered|Requests created in the period, those with one quotation or more, those with an order|Later events outside the page's moment|
|Answered inquiries and median hours|From consent to the first supplier message or deal step, whichever is earlier|Answers outside the platform|
|Orders and value|Orders created in the period and the sum of accepted quotation totals|Delivery and payment. The platform sees neither|
|Contracted MRR|Current paid plans at list price. Annual terms count as one twelfth|Trials, free plans. Contracts without a list price are counted and shown as unpriced|
|Churned|Companies without a paid plan now that cancelled, or whose paid time ended, in the period|A cancellation at the provider appears only when the paid time ends|

In simulator mode MRR is not income. No money moved.

## Advertising effectiveness

At lead creation the buyer submits the displayed campaign ID or leaves it unset for an organic inquiry. The router validates a supplied ID against the highest campaign ID on the listing with active status and started + days × interval '1 day' later than database now(). Early completion stops new attribution. Existing leads keep their link, even if qualified later. This is placement eligibility, not proof of exposure or incremental lift. No lookback after expiry. Use campaign ID, not current listing status, to join.

For completed campaigns sum manually supplied sandbox spend once per campaign. Budget utilization = spend / budget. CPL = spend / distinct linked leads. Cost per qualified lead uses distinct qualified linked leads instead. Report qualification cutoff. Zero before completion is not observed spend. Supplier costs are not platform advertising revenue.

Future provider metrics require separately labeled provider, manual, estimated and demo datasets. For matching delivery periods CTR = clicks / impressions, CPC = spend / clicks, CPM = 1000 × spend / impressions. Proposed attribution assigns each paid order to the last validated click in the preceding seven days for the same buyer and supplier, no view-through. Conversion rate = distinct converting clicks / eligible clicks, CPA = spend / attributed paid orders and ROAS = attributed net revenue / spend. Wait seven days for maturity. All unavailable today, including impressions, clicks and paid conversions.
