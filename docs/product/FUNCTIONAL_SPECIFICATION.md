# FUNCTIONAL SPECIFICATION

## Cross-module contracts

Proposed operations describe intent. Resolve actor and organization from authenticated context. Validate references, state and input before committing mutation, audit and deduplication key together. Return validation errors by field, 401 for expired authentication, 403 for role denial, 404 for foreign private objects, 409 for state conflicts and 429 with retry guidance. Reload after conflicts.

**J1–3** · Only approved active stores and visible listings enter discovery. Require buyer-confirmed dimensions with units, board grade, print, positive integer quantity, postcode and deadline for boxes. Compare identical specifications and quantities. Display INR total = quantity × unit price + freight + tax in integer paise, payment terms, delivery and validity. Block comparison on missing components. Expire open requests at deadline. Record won, declined or unknown explicitly. A demo skips freight and captures purpose and permission.

**J4** · Lock organization usage on publication. Upgrade only on simulated confirmation. Proposed proration is the positive monthly price difference × remaining seconds / period seconds rounded once to nearest paise. Preserve UTC anniversary day, clamp short months and restore original day next month. On failed renewal show in-app reminder and retry option. At expiry or immediate sandbox cancellation revert to Free, hide excess newest items first and retain drafts and leads. Reject unsupported plan or currency. No real charges.

**J5–7** · Proposal records separate INR service fee and media cap. Only owner approves current version. Allow cancellation before activation, stop active simulations via audited operator action. CTR = clicks / impressions. Isolate admin evidence from public profiles. On denial write security event outside the rolled-back transaction.


## A · Public marketplace

PR-001 · Return only live listings from verified active stores.

**UI-A and main flow** · Search category and district → open result → inquire. Show the current state, permitted next action and inline validation.

**API-A** · `GET /search` (proposed focal operation). Data includes category, district, listing ID. Emit `search_completed` with scoped IDs.

**Alternative and errors** · empty results offer RFQ. Boundary case — suspended seller disappears on next read. On timeout reload authoritative state before retry.

**Dependencies** · DEF (module letters). **Measure** · searches with result, weekly by organization and cohort.

## B · Authentication and multi-tenancy

PR-002 · Derive scope from active membership and revoke on logout.

**UI-B and main flow** · Register → sign in → select membership → sign out. Show the current state, permitted next action and inline validation.

**API-B** · `POST /sessions` (proposed focal operation). Data includes user, membership, expiry. Emit `workspace_selected` with scoped IDs.

**Alternative and errors** · expired session requires sign-in. Boundary case — one remaining second valid, expiry instant denied. On timeout reload authoritative state before retry.

**Dependencies** · R (module letters). **Measure** · successful sign-ins, weekly by organization and cohort.

## C · Business verification

PR-003 · Reject duplicate IDs and non-PDF or mismatched content before review.

**UI-C and main flow** · Enter business ID → upload proof → submit → independent admin decides. Show the current state, permitted next action and inline validation.

**API-C** · `POST /businesses` (proposed focal operation). Data includes normalized ID, private file, review reason. Emit `business_reviewed` with scoped IDs.

**Alternative and errors** · return rejection reason for resubmission. Boundary case — 5 MiB accepted, one extra byte refused. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · approvals within two days, weekly by organization and cohort.

## D · Supplier storefront

PR-004 · Require verification and globally unique normalized slug.

**UI-D and main flow** · Preview name and district → reserve slug → publish. Show the current state, permitted next action and inline validation.

**API-D** · `POST /stores` (proposed focal operation). Data includes org, slug, description. Emit `store_published` with scoped IDs.

**Alternative and errors** · suggest alternative on collision. Boundary case — last available slug awarded once. On timeout reload authoritative state before retry.

**Dependencies** · C (module letters). **Measure** · verified firms publishing, weekly by organization and cohort.

## E · Physical catalog

PR-005 · Require positive integer MOQ, nonnegative INR price and available shared quota.

**UI-E and main flow** · Draft SKU → enter unit and MOQ → preview → publish. Show the current state, permitted next action and inline validation.

**API-E** · `POST /products` (proposed focal operation). Data includes SKU, MOQ, price in paise, currency. Emit `product_published` with scoped IDs.

**Alternative and errors** · keep invalid draft private. Boundary case — MOQ 1 passes, 0 fails. On timeout reload authoritative state before retry.

**Dependencies** · DK (module letters). **Measure** · stores with live SKU, weekly by organization and cohort.

## F · Software and SaaS

PR-006 · Require live SaaS listing and deduplicate requests per buyer and listing per day.

**UI-F and main flow** · Publish SaaS plan → buyer selects demo → capture consent → create CRM lead. Show the current state, permitted next action and inline validation.

**API-F** · `POST /demos` (proposed focal operation). Data includes plan, buyer, consent timestamp, source. Emit `demo_requested` with scoped IDs.

**Alternative and errors** · show existing request on retry. Boundary case — second same-day request creates no extra lead. On timeout reload authoritative state before retry.

**Dependencies** · DKH (module letters). **Measure** · demos linked to one lead, weekly by organization and cohort.

## G · Buyer portal

PR-007 · Route only to listing owner and block self-inquiry.

**UI-G and main flow** · Open listing → enter need and deadline → consent → send. Show the current state, permitted next action and inline validation.

**API-G** · `POST /inquiries` (proposed focal operation). Data includes buyer, listing, need, due date. Emit `inquiry_sent` with scoped IDs.

**Alternative and errors** · withdraw before supplier response. Boundary case — deadline equal to now rejected. On timeout reload authoritative state before retry.

**Dependencies** · AB (module letters). **Measure** · inquiries receiving reply, weekly by organization and cohort.

## H · Lead management

PR-008 · Merge normalized contacts within organization while preserving distinct needs.

**UI-H and main flow** · Open inbox → confirm need and contact permission → assign → qualify. Show the current state, permitted next action and inline validation.

**API-H** · `PATCH /leads/{id}` (proposed focal operation). Data includes source ID, contact key, stage, assignee. Emit `lead_qualified` with scoped IDs.

**Alternative and errors** · disqualify with reason. Boundary case — missing permission blocks qualification. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · distinct qualified needs, weekly by organization and cohort.

## I · RFQ and quotes

PR-009 · Only author accepts one current unexpired INR quote atomically, suppliers see own bids only.

**UI-I and main flow** · Post quantity and due date → invited suppliers quote → compare totals and delivery → accept. Show the current state, permitted next action and inline validation.

**API-I** · `POST /rfqs/{id}/accept` (proposed focal operation). Data includes RFQ, quote versions, unit price, freight, tax, valid until. Emit `quote_accepted` with scoped IDs.

**Alternative and errors** · request revision if terms differ. Boundary case — at expiry reject, just before allow. On timeout reload authoritative state before retry.

**Dependencies** · BC (module letters). **Measure** · RFQs with two valid bids, weekly by organization and cohort.

## J · Orders

PR-010 · One order per accepted quote, no settlement.

**UI-J and main flow** · Review accepted snapshot → issue PO → supplier acknowledges. Show the current state, permitted next action and inline validation.

**API-J** · `POST /orders` (proposed focal operation). Data includes accepted quote ID, immutable terms, PO number. Emit `order_issued` with scoped IDs.

**Alternative and errors** · return original PO for duplicate. Boundary case — zero accepted quotes blocks issue. On timeout reload authoritative state before retry.

**Dependencies** · I (module letters). **Measure** · unique POs per acceptance, weekly by organization and cohort.

## K · Subscriptions

PR-011 · Only trusted confirmation changes capacity, ignore duplicate or older callbacks.

**UI-K and main flow** · Choose Pro → confirm sandbox payment → inspect usage → upgrade → cancel immediately in sandbox. Show the current state, permitted next action and inline validation.

**API-K** · `POST /subscriptions` (proposed focal operation). Data includes plan version, event ID, period, usage. Emit `plan_activated` with scoped IDs.

**Alternative and errors** · failed renewal shows retry and preserves paid-through access. Boundary case — 2/20/100 allowed, next publication denied. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · confirmed plans with correct quota, weekly by organization and cohort.

## L · Managed advertising

PR-012 · No self-approval or external spend, changes invalidate approval.

**UI-L and main flow** · Customer requests → manager reviews → proposes → owner approves version → manager activates simulation. Show the current state, permitted next action and inline validation.

**API-L** · `POST /campaigns` (proposed focal operation). Data includes budget, fee, dates, approval version. Emit `campaign_activated` with scoped IDs.

**Alternative and errors** · cancel stops future simulated activity. Boundary case — zero or negative media budget rejected. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · approved simulations started, weekly by organization and cohort.

## M · Advertising reports

PR-013 · Label simulated data and reject clicks above impressions or spend above cap.

**UI-M and main flow** · Enter sandbox counts as manager → reconcile → owner opens report. Show the current state, permitted next action and inline validation.

**API-M** · `GET /campaigns/{id}/report` (proposed focal operation). Data includes day, impressions, clicks, simulated cost. Emit `report_viewed` with scoped IDs.

**Alternative and errors** · show unavailable CTR without impressions. Boundary case — exact budget accepted, extra paise blocked. On timeout reload authoritative state before retry.

**Dependencies** · L (module letters). **Measure** · reports reconciled, weekly by organization and cohort.

## N · Communications

PR-014 · Only recipient sees notice and target permissions are rechecked.

**UI-N and main flow** · Receive in-app notice → open authorized record → mark read. Show the current state, permitted next action and inline validation.

**API-N** · `PATCH /notices/{id}` (proposed focal operation). Data includes recipient, source, read time. Emit `notice_read` with scoped IDs.

**Alternative and errors** · removed target shows unavailable. Boundary case — second read preserves first timestamp. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · notices opened, weekly by organization and cohort.

## O · Business analytics

PR-015 · Deduplicate by source and exclude test activity in live view.

**UI-O and main flow** · Choose week → inspect funnel → drill into leads. Show the current state, permitted next action and inline validation.

**API-O** · `GET /metrics` (proposed focal operation). Data includes org, event ID, time, source. Emit `funnel_viewed` with scoped IDs.

**Alternative and errors** · show separate sandbox preview. Boundary case — end instant belongs to next week. On timeout reload authoritative state before retry.

**Dependencies** · H (module letters). **Measure** · counts matching CRM, weekly by organization and cohort.

## P · AI assistance

PR-016 · No autonomous sends or private cross-company context.

**UI-P and main flow** · Opt in → generate draft → edit → explicitly approve. Show the current state, permitted next action and inline validation.

**API-P** · `POST /drafts` (proposed focal operation). Data includes authorized context, model version, review. Emit `draft_reviewed` with scoped IDs.

**Alternative and errors** · manual drafting on provider failure. Boundary case — zero approved inputs blocks generation. On timeout reload authoritative state before retry.

**Dependencies** · HR (module letters). **Measure** · accepted drafts, weekly by organization and cohort.

## Q · Super Admin

PR-017 · Require privileged role and reason, subscription view read-only.

**UI-Q and main flow** · Review proof → decide → hide listing → inspect plan → inspect audit. Show the current state, permitted next action and inline validation.

**API-Q** · `POST /moderation` (proposed focal operation). Data includes actor, reason, target, before and after. Emit `moderation_recorded` with scoped IDs.

**Alternative and errors** · restore after appeal with new audit entry. Boundary case — empty reason rejected. On timeout reload authoritative state before retry.

**Dependencies** · CK (module letters). **Measure** · decisions with audit trail, weekly by organization and cohort.

## R · Trust and security

PR-018 · Check membership and object rights on every read and write, conceal foreign existence.

**UI-R and main flow** · A requests B record → refuse → inspect restricted event. Show the current state, permitted next action and inline validation.

**API-R** · `GET /security-events` (proposed focal operation). Data includes actor, scope, request ID, outcome. Emit `access_denied` with scoped IDs.

**Alternative and errors** · deny even if logging fails and alert operations. Boundary case — first request after membership removal denied. On timeout reload authoritative state before retry.

**Dependencies** · – (module letters). **Measure** · denials with evidence, weekly by organization and cohort.

## S · Integrations

PR-019 · Allowlisted targets only, back off on 429 and stop on revoked grant.

**UI-S and main flow** · Authorize destination → queue export → inspect attempts → replay. Show the current state, permitted next action and inline validation.

**API-S** · `POST /exports` (proposed focal operation). Data includes scope, destination, retry key, attempt. Emit `export_attempted` with scoped IDs.

**Alternative and errors** · quarantine after retry exhaustion. Boundary case — third failure stops automatic retries. On timeout reload authoritative state before retry.

**Dependencies** · BR (module letters). **Measure** · exports delivered once, weekly by organization and cohort.
