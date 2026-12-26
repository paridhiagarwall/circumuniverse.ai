# Growth funnel analysis

Use [event targets](EVENT_TRACKING_PLAN.md) to build cohorts, not totals from successive dashboard screens. The windows below are proposed analysis defaults. Anchor each row on the first step in the reporting period. Include only cohorts whose entire window has elapsed by the extraction cutoff. Require ordered steps within that window, allowing transactional ties. Report entrants, survivors, drop-off, step conversion (survivors / prior survivors), cumulative conversion (survivors / entrants) and median elapsed time among converters. Show immature cohorts separately.

|Path and grain|Steps from anchor|Window|
|---|---|---|
|Supplier activation per supplier org|organization_created → business_verified by target org → first storefront_published → first product_published|14 days|
|Buyer activation per buyer org|organization_created → first lead_created or rfq_created. Show both branches and deduplicate union.|7 days|
|Inquiry quality per lead|lead_created → lead_qualified on same target|7 days|
|Marketplace per request|rfq_created → first quotation_submitted via quotes.request → order via orders.request|30 days|
|Offer conversion per quote|quotation_submitted → quotation_accepted on same quote before expires|Through quote expiry, up to 90 days|
|Subscription per new supplier org|organization_created → first subscription_started via payments.org. Show failures separately.|30 days|
|Placement per campaign|campaign_requested → campaign_proposed → campaign_approved → campaign_activated|14 days|
|Placement delivery per activated campaign|campaign_activated → at least one linked lead during eligibility → at least one such lead qualified within seven days of creation|Scheduled duration plus seven days|

## Interpretation

- Activation rate is cumulative conversion to the final activation step. Verification submission is automatic. Buyer actions do not require verification. Seeded organizations lack registration anchors.
- Inquiry submission and lead creation are one write. A lead has no RFQ or order key. Do not join by date, title or matching organizations to infer sales. View-to-inquiry conversion is unavailable.
- For supplier response quality, report share of all RFQs receiving an offer within 48 hours, median and p90 first-response time among responders, and distinct quoting suppliers per RFQ. Include unanswered requests in coverage. A first quote need not be the winner. Acceptance and order creation are atomic. Reconcile them as a consistency check.
- For campaigns, track pre-activation cancellations separately and compare completed vs overdue active statuses at scheduled end. Manual completion can occur early. Compare campaign qualification shares by category with unlinked leads descriptively only.
- For retention, cohort each organization by first active UTC week using the [engagement rules](METRIC_DEFINITIONS.md). Week-four retention is the share active again in week four, excluding cohorts without four full follow-up weeks. Track repeat ordered pairs separately. Referral-to-activation remains blocked by missing referral identifiers.

Inspect losses by cohort week, organization kind and city where appropriate. Use listing category only on listing-linked paths. Avoid historical segmentation by today's plan. Report missing anchors and denominators alongside rates. No production cohort or experiment results are implied.
