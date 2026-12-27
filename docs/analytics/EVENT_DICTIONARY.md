# Event dictionary

Table `product_events`, version 1. Columns are name, version, actor, org, at, source, props and a unique key. Props hold `ref`, a record number, or `page`, a known page name. They never hold an email address, a title, a search text or a note.

## Trusted events

|Name|Organization|Source|`ref`|
|---|---|---|---|
|signup_completed|New business|`user_registered`|Member|
|email_verified|Business|`contact_confirmed`|Organization|
|verification_submitted|Business|`business_verification_submitted`|Organization|
|business_verified|Verified business|`business_verified`|Organization|
|storefront_published|Supplier|`storefront_published`, each save|Organization|
|listing_published|Supplier|`product_published`|Listing|
|inquiry_submitted|Buyer|`inquiry_submitted`|Inquiry|
|inquiry_received|Supplier|Same action|Inquiry|
|lead_qualified|Supplier|`lead_qualified`|Inquiry|
|quotation_submitted|Supplier|`quotation_submitted`|Quotation|
|quotation_accepted|Buyer|`quotation_accepted`|Quotation|
|order_created|Buyer|`order_created`|Order|
|subscription_started|Supplier|Free or trial becomes a paid plan|None|
|subscription_upgraded|Supplier|Paid plan with a higher price|None|
|subscription_cancelled|Supplier|Cancellation action, or a paid plan set to Free|Payment, or none|
|payment_failed|Supplier|Failed payment action, or a new grace period|Payment, or none|
|payment_recovered|Supplier|Grace period cleared on a paid plan|None|
|campaign_requested, campaign_approved, campaign_completed|Advertiser|Same actions|Campaign|

The actor is empty when staff or a worker caused the event.

## Client events

|Name|Props|
|---|---|
|page_viewed|`page`|
|marketplace_searched|None. The search text is never sent to the table|
|supplier_viewed|`ref`, a verified supplier|
|product_viewed|`ref`, a visible listing|
|notification_opened|`ref`, a notification of the same organization|
|feedback_submitted|`page`|

The workspace sends page_viewed, marketplace_searched, supplier_viewed and notification_opened. It sends no event for staff. It sends page_viewed only for the page names in `workspace_pages()`, and the Advertising page uses its first name, Campaigns. It does not send product_viewed or feedback_submitted yet, because it has no product page and no feedback form.

## Metrics

Each metric on the Analytics page shows its definition. Days follow Asia/Kolkata. A subscription that a provider cancels at period end counts as churned when the period ends, but it has no `subscription_cancelled` event.
