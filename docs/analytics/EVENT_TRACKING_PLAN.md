# Growth event tracking plan

[Router](../../backend/growth/server.js) writes [growth.events](../../backend/growth/001.sql) in the business transaction. Rollback removes success events. A 403 separately attempts denied after rollback. Other errors, login, logout, reads and direct [seed inserts](../../backend/growth/seed.js) produce no events. This is a partial audit stream, not a deployed analytics pipeline.

## Stored envelope

Use (database instance, events.id) for replay deduplication. actor is members.id, org is the acting organization, action is the name below, target is an untyped integer and created is PostgreSQL timestamptz default now() at transaction start. Convert to UTC. Same-transaction events can tie. ID breaks ties for display only, not commit order. No request ID, event version, source channel, payload or automatic retry deduplication. Validate joins by action and target. Reconcile missing targets separately. Derive properties below from tables, marking mutable values as current snapshots.

|Recorded action|Trigger and actor|Target and useful joins|
|---|---|---|
|organization_created, business_verification_submitted|Supplier owner or buyer registration, automatic submission without document review|organizations.id → kind, city|
|user_registered|Same registration|members.id → org, role|
|business_verified|Admin verifies pending org|organizations.id is subject tenant, not admin org|
|storefront_published|Verified owner saves bio, including edits|organizations.id, first per org for activation|
|product_created, product_published|Verified supplier owner or sales adds visible listing, simultaneous|listings.id → org, category, price, minimum|
|listing_hidden|Admin moderation|listings.id → org|
|inquiry_submitted, lead_created|Buyer contacts listing, simultaneous|leads.id → buyer, listing, campaign, listings.org|
|lead_qualified|Listing supplier owner or sales flags lead|leads.id, same joins|
|rfq_created|Buyer opens request|requests.id → buyer, qty|
|quotation_submitted|Verified supplier owner or sales offers terms|quotes.id → supplier, request, total, expires|
|quotation_accepted|Request buyer accepts valid offer|quotes.id → request, supplier|
|order_created|Same acceptance|orders.id → quote, request|
|subscription_started, subscription_upgraded, subscription_downgraded|Owner simulates paid change from effective Free, Pro to Scale or Scale to Pro respectively|payments.id → org, plan, revision, amount|
|subscription_cancelled, payment_failed|Owner selects Free or simulates failure|payments.id → outcome, plan, revision|
|campaign_requested|Verified owner requests placement|campaigns.id → org, listing, days, budget|
|campaign_proposed, campaign_activated, campaign_completed|Ads operator proposes, starts or closes|campaigns.id → beneficiary org, started, spend|
|campaign_approved, campaign_cancelled|Owning owner approves proposal or cancels before activation|campaigns.id → org|
|denied|Forbidden operation, acting member if available|Optional supplied id, untrusted and ambiguous. Never infer subject or count as engagement|

## Missing instrumentation

Proposed supplier_viewed and product_viewed fire on successful foreground detail render, never on search results or prefetch. Capture subject org, listing ID for product, actor and acting org when signed in, consented ephemeral visit ID otherwise, UTC occurrence time, source class, event UUID and schema version. Drop retries by UUID and collapse repeat views per visit, subject and 30-minute window for unique reach. Exclude owner previews and automation. No such endpoint exists. Referral attribution needs a consented referral ID and redemption event. Ad measurement also needs validated impression, click, delivery and conversion records with provider IDs and measurement provenance.

## Privacy and checks

Restrict raw events to authorized operators. Scope any derived tenant output by verified participation and suppress small external cohorts. Use pseudonymous IDs, exclude passwords, cookies, email, notes, terms, audience text and search strings. Require consent where applicable before optional tracking. Define retention, deletion, access logging and environment separation before rollout. No automated retention or consent enforcement is demonstrated here.

Reconcile paired events against committed rows, counting distinct business targets per action. Expect one lead per buyer/listing, quote per supplier/request and order per request. Flag duplicate first transitions, orphan targets, negative elapsed times and missing event coverage. Repeated store saves and distinct billing revisions are legitimate. Admin state only exposes 100 latest events, so historical reporting needs a scoped database read.

## Website totals

The public website uses a separate table, `site_totals`. Names, storage and limits are in [conversion strategy](../marketing/CONVERSION_STRATEGY.md).
