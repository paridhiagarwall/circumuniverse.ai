# USER STORIES

Module letters reference [epics](EPICS.md). Dash means no upstream module.

## Status on 27 December 2026

Stories US-001 to US-019 below are the first targets. Their endpoint names are proposals and differ from the code. Use this table for what exists.

|Stories|Status|Proof|
|---|---|---|
|US-001 to US-009|Verified locally|`flow.js`, `journey.mjs`, `catalog-scenario.js`, `crm-scenario.js`|
|US-010 Orders|Verified locally|`flow.js`, `procurement-scenario.js`|
|US-011 Subscriptions|Verified in the simulator and with offline provider fixtures|`subscriptions-scenario.js`, `provider-drill.sh`|
|US-012, US-013 Advertising|Verified as manual work|`advertising-scenario.js`|
|US-014 Communications|Verified locally|`inbox-scenario.js`, `procurement-journey.mjs`|
|US-015 Analytics|Verified locally|`engage-scenario.js`|
|US-016 AI assistance|Deferred|None|
|US-017 Super Admin|Verified locally|`console-scenario.js`|
|US-018 Trust and security|Verified locally. Another agent reviewed it. No person has|`isolation.sql`, `security-scenario.js`|
|US-019 Integrations|Verified offline|`provider-drill.sh`|

## Stories added in Phase 3

|ID|Story|Accepted when|Status|
|---|---|---|---|
|US-020|As a supplier owner, I import my product list, so that I do not type each item|Good rows are saved, bad rows show a reason, and the plan limit holds|Verified: `catalog-scenario.js`|
|US-021|As a buyer, I compare saved products side by side|Only published products appear, and missing values say "Not stated"|Verified: `catalog-journey.mjs`|
|US-022|As a salesperson, I move a deal and record why it was lost|A stale move is refused, and the history shows who moved it|Verified: `crm-scenario.js`|
|US-023|As an owner, I see the exact price before I change my plan|The preview equals the charge, and a downgrade waits for the paid date|Verified in the engine: `subscriptions-scenario.js`. Page in CU-BIL-002|
|US-024|As an owner, I try a paid plan once without a card|The trial ends by itself and never starts twice|Verified: `subscriptions-scenario.js`|
|US-025|As an owner, I approve the budget, fee and text of a campaign|Nothing starts before all three, and approved terms cannot change|Verified: `advertising-scenario.js`|
|US-026|As an administrator, I need a colleague's approval to suspend a business|My own approval is refused|Verified: `console-scenario.js`|
|US-027|As support, I answer a ticket and keep private notes|The customer never sees a note|Verified: `console-scenario.js`|
|US-028|As customer success, I see why a customer is at risk|Each deduction shows a reason|Verified: `engage-scenario.js`|
|US-029|As a growth manager, I draw a journey and test it on one company before I publish|A broken drawing cannot be published|Verified: `engage-scenario.js`|
|US-030|As a customer, I switch guidance off|No further guidance arrives|Verified: `engage-scenario.js`|
|US-031|As an owner, I start again after a checkout that nobody paid|The old checkout closes, and a late payment waits for a person|Verified: `provider-scenario.js`|

## First target stories

## US-001 · E-A · Public marketplace

As a buyer, I want to find local stockists, so that I can avoid calling irrelevant sellers.

Objective — avoid calling irrelevant sellers. Must · M · MVP. See the status table. Precondition — buyer with eligible source records from DEF or an isolated test fixture.

PR-001 · Return only live listings from verified active stores.

**UI-A and main flow** · Search category and district → open result → inquire. Show the current state, permitted next action and inline validation.

**API-A** · `GET /search` (proposed focal operation). Data includes category, district, listing ID. Emit `search_completed` with scoped IDs.

**Alternative and errors** · empty results offer RFQ. Boundary case — suspended seller disappears on next read. On timeout reload authoritative state before retry.

**Dependencies** · DEF (module letters). **Measure** · searches with result, weekly by organization and cohort.

- TC-001-1 **Positive** · Given an eligible buyer, when completing Search category and district → open result → inquire, then record search_completed once and verify category, district, listing ID against the submitted or source record.
- TC-001-2 **Negative** · Given the Public marketplace screen, when the exception occurs, then empty results offer RFQ.
- TC-001-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify suspended seller disappears on next read.
- TC-001-4 **Permission** · Given a signed-out visitor, when requesting private Public marketplace details, then require sign-in and return no private fields.
- TC-001-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Public marketplace, then disclose no private fields, change no business data and record denial.
- TC-001-6 **Concurrency** · Given two clients on one version, when GET /search runs concurrently, then each result reflects a complete authorized snapshot.
- TC-001-7 **Recovery** · Given a lost response, when retrying GET /search with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-002 · E-B · Authentication and multi-tenancy

As a organization owner, I want to register and select a workspace, so that I can keep company records separate.

Objective — keep company records separate. Must · L · MVP. See the status table. Precondition — organization owner with eligible source records from R or an isolated test fixture.

PR-002 · Derive scope from active membership and revoke on logout.

**UI-B and main flow** · Register → sign in → select membership → sign out. Show the current state, permitted next action and inline validation.

**API-B** · `POST /sessions` (proposed focal operation). Data includes user, membership, expiry. Emit `workspace_selected` with scoped IDs.

**Alternative and errors** · expired session requires sign-in. Boundary case — one remaining second valid, expiry instant denied. On timeout reload authoritative state before retry.

**Dependencies** · R (module letters). **Measure** · successful sign-ins, weekly by organization and cohort.

- TC-002-1 **Positive** · Given an eligible organization owner, when completing Register → sign in → select membership → sign out, then record workspace_selected once and verify user, membership, expiry against the submitted or source record.
- TC-002-2 **Negative** · Given the Authentication and multi-tenancy screen, when the exception occurs, then expired session requires sign-in.
- TC-002-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify one remaining second valid, expiry instant denied.
- TC-002-4 **Permission** · Given a signed-out visitor, when requesting private Authentication and multi-tenancy details, then require sign-in and return no private fields.
- TC-002-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Authentication and multi-tenancy, then disclose no private fields, change no business data and record denial.
- TC-002-6 **Concurrency** · Given two clients on one version, when POST /sessions runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-002-7 **Recovery** · Given a lost response, when retrying POST /sessions with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-003 · E-C · Business verification

As a supplier owner, I want to submit company evidence, so that I can earn publication rights.

Objective — earn publication rights. Must · M · MVP. See the status table. Precondition — supplier owner with eligible source records from B or an isolated test fixture.

PR-003 · Reject duplicate IDs and non-PDF or mismatched content before review.

**UI-C and main flow** · Enter business ID → upload proof → submit → independent admin decides. Show the current state, permitted next action and inline validation.

**API-C** · `POST /businesses` (proposed focal operation). Data includes normalized ID, private file, review reason. Emit `business_reviewed` with scoped IDs.

**Alternative and errors** · return rejection reason for resubmission. Boundary case — 5 MiB accepted, one extra byte refused. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · approvals within two days, weekly by organization and cohort.

- TC-003-1 **Positive** · Given an eligible supplier owner, when completing Enter business ID → upload proof → submit → independent admin decides, then record business_reviewed once and verify normalized ID, private file, review reason against the submitted or source record.
- TC-003-2 **Negative** · Given the Business verification screen, when the exception occurs, then return rejection reason for resubmission.
- TC-003-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify 5 MiB accepted, one extra byte refused.
- TC-003-4 **Permission** · Given a signed-out visitor, when requesting private Business verification details, then require sign-in and return no private fields.
- TC-003-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Business verification, then disclose no private fields, change no business data and record denial.
- TC-003-6 **Concurrency** · Given two clients on one version, when POST /businesses runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-003-7 **Recovery** · Given a lost response, when retrying POST /businesses with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-004 · E-D · Supplier storefront

As a verified supplier, I want to publish my company profile, so that I can give buyers a trusted destination.

Objective — give buyers a trusted destination. Must · M · MVP. See the status table. Precondition — verified supplier with eligible source records from C or an isolated test fixture.

PR-004 · Require verification and globally unique normalized slug.

**UI-D and main flow** · Preview name and district → reserve slug → publish. Show the current state, permitted next action and inline validation.

**API-D** · `POST /stores` (proposed focal operation). Data includes org, slug, description. Emit `store_published` with scoped IDs.

**Alternative and errors** · suggest alternative on collision. Boundary case — last available slug awarded once. On timeout reload authoritative state before retry.

**Dependencies** · C (module letters). **Measure** · verified firms publishing, weekly by organization and cohort.

- TC-004-1 **Positive** · Given an eligible verified supplier, when completing Preview name and district → reserve slug → publish, then record store_published once and verify org, slug, description against the submitted or source record.
- TC-004-2 **Negative** · Given the Supplier storefront screen, when the exception occurs, then suggest alternative on collision.
- TC-004-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify last available slug awarded once.
- TC-004-4 **Permission** · Given a signed-out visitor, when requesting private Supplier storefront details, then require sign-in and return no private fields.
- TC-004-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Supplier storefront, then disclose no private fields, change no business data and record denial.
- TC-004-6 **Concurrency** · Given two clients on one version, when POST /stores runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-004-7 **Recovery** · Given a lost response, when retrying POST /stores with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-005 · E-E · Physical catalog

As a store owner, I want to publish a bearing SKU, so that I can attract precise inquiries.

Objective — attract precise inquiries. Must · M · MVP. See the status table. Precondition — store owner with eligible source records from DK or an isolated test fixture.

PR-005 · Require positive integer MOQ, nonnegative INR price and available shared quota.

**UI-E and main flow** · Draft SKU → enter unit and MOQ → preview → publish. Show the current state, permitted next action and inline validation.

**API-E** · `POST /products` (proposed focal operation). Data includes SKU, MOQ, price in paise, currency. Emit `product_published` with scoped IDs.

**Alternative and errors** · keep invalid draft private. Boundary case — MOQ 1 passes, 0 fails. On timeout reload authoritative state before retry.

**Dependencies** · DK (module letters). **Measure** · stores with live SKU, weekly by organization and cohort.

- TC-005-1 **Positive** · Given an eligible store owner, when completing Draft SKU → enter unit and MOQ → preview → publish, then record product_published once and verify SKU, MOQ, price in paise, currency against the submitted or source record.
- TC-005-2 **Negative** · Given the Physical catalog screen, when the exception occurs, then keep invalid draft private.
- TC-005-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify MOQ 1 passes, 0 fails.
- TC-005-4 **Permission** · Given a signed-out visitor, when requesting private Physical catalog details, then require sign-in and return no private fields.
- TC-005-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Physical catalog, then disclose no private fields, change no business data and record denial.
- TC-005-6 **Concurrency** · Given two clients on one version, when POST /products runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-005-7 **Recovery** · Given a lost response, when retrying POST /products with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-006 · E-F · Software and SaaS

As a software vendor, I want to offer a demo, so that I can capture purchase intent without shipping.

Objective — capture purchase intent without shipping. Must · M · MVP. See the status table. Precondition — software vendor with eligible source records from DKH or an isolated test fixture.

PR-006 · Require live SaaS listing and deduplicate requests per buyer and listing per day.

**UI-F and main flow** · Publish SaaS plan → buyer selects demo → capture consent → create CRM lead. Show the current state, permitted next action and inline validation.

**API-F** · `POST /demos` (proposed focal operation). Data includes plan, buyer, consent timestamp, source. Emit `demo_requested` with scoped IDs.

**Alternative and errors** · show existing request on retry. Boundary case — second same-day request creates no extra lead. On timeout reload authoritative state before retry.

**Dependencies** · DKH (module letters). **Measure** · demos linked to one lead, weekly by organization and cohort.

- TC-006-1 **Positive** · Given an eligible software vendor, when completing Publish SaaS plan → buyer selects demo → capture consent → create CRM lead, then record demo_requested once and verify plan, buyer, consent timestamp, source against the submitted or source record.
- TC-006-2 **Negative** · Given the Software and SaaS screen, when the exception occurs, then show existing request on retry.
- TC-006-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify second same-day request creates no extra lead.
- TC-006-4 **Permission** · Given a signed-out visitor, when requesting private Software and SaaS details, then require sign-in and return no private fields.
- TC-006-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Software and SaaS, then disclose no private fields, change no business data and record denial.
- TC-006-6 **Concurrency** · Given two clients on one version, when POST /demos runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-006-7 **Recovery** · Given a lost response, when retrying POST /demos with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-007 · E-G · Buyer portal

As a procurement buyer, I want to send a specification, so that I can receive relevant replies.

Objective — receive relevant replies. Must · M · MVP. See the status table. Precondition — procurement buyer with eligible source records from AB or an isolated test fixture.

PR-007 · Route only to listing owner and block self-inquiry.

**UI-G and main flow** · Open listing → enter need and deadline → consent → send. Show the current state, permitted next action and inline validation.

**API-G** · `POST /inquiries` (proposed focal operation). Data includes buyer, listing, need, due date. Emit `inquiry_sent` with scoped IDs.

**Alternative and errors** · withdraw before supplier response. Boundary case — deadline equal to now rejected. On timeout reload authoritative state before retry.

**Dependencies** · AB (module letters). **Measure** · inquiries receiving reply, weekly by organization and cohort.

- TC-007-1 **Positive** · Given an eligible procurement buyer, when completing Open listing → enter need and deadline → consent → send, then record inquiry_sent once and verify buyer, listing, need, due date against the submitted or source record.
- TC-007-2 **Negative** · Given the Buyer portal screen, when the exception occurs, then withdraw before supplier response.
- TC-007-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify deadline equal to now rejected.
- TC-007-4 **Permission** · Given a signed-out visitor, when requesting private Buyer portal details, then require sign-in and return no private fields.
- TC-007-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Buyer portal, then disclose no private fields, change no business data and record denial.
- TC-007-6 **Concurrency** · Given two clients on one version, when POST /inquiries runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-007-7 **Recovery** · Given a lost response, when retrying POST /inquiries with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-008 · E-H · Lead management

As a supplier rep, I want to qualify an inquiry, so that I can focus follow-up on real demand.

Objective — focus follow-up on real demand. Must · M · MVP. See the status table. Precondition — supplier rep with eligible source records from B or an isolated test fixture.

PR-008 · Merge normalized contacts within organization while preserving distinct needs.

**UI-H and main flow** · Open inbox → confirm need and contact permission → assign → qualify. Show the current state, permitted next action and inline validation.

**API-H** · `PATCH /leads/{id}` (proposed focal operation). Data includes source ID, contact key, stage, assignee. Emit `lead_qualified` with scoped IDs.

**Alternative and errors** · disqualify with reason. Boundary case — missing permission blocks qualification. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · distinct qualified needs, weekly by organization and cohort.

- TC-008-1 **Positive** · Given an eligible supplier rep, when completing Open inbox → confirm need and contact permission → assign → qualify, then record lead_qualified once and verify source ID, contact key, stage, assignee against the submitted or source record.
- TC-008-2 **Negative** · Given the Lead management screen, when the exception occurs, then disqualify with reason.
- TC-008-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify missing permission blocks qualification.
- TC-008-4 **Permission** · Given a signed-out visitor, when requesting private Lead management details, then require sign-in and return no private fields.
- TC-008-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Lead management, then disclose no private fields, change no business data and record denial.
- TC-008-6 **Concurrency** · Given two clients on one version, when PATCH /leads/{id} runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-008-7 **Recovery** · Given a lost response, when retrying PATCH /leads/{id} with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-009 · E-I · RFQ and quotes

As a buyer, I want to compare supplier offers, so that I can select one viable quote.

Objective — select one viable quote. Must · L · MVP. See the status table. Precondition — buyer with eligible source records from BC or an isolated test fixture.

PR-009 · Only author accepts one current unexpired INR quote atomically, suppliers see own bids only.

**UI-I and main flow** · Post quantity and due date → invited suppliers quote → compare totals and delivery → accept. Show the current state, permitted next action and inline validation.

**API-I** · `POST /rfqs/{id}/accept` (proposed focal operation). Data includes RFQ, quote versions, unit price, freight, tax, valid until. Emit `quote_accepted` with scoped IDs.

**Alternative and errors** · request revision if terms differ. Boundary case — at expiry reject, just before allow. On timeout reload authoritative state before retry.

**Dependencies** · BC (module letters). **Measure** · RFQs with two valid bids, weekly by organization and cohort.

- TC-009-1 **Positive** · Given an eligible buyer, when completing Post quantity and due date → invited suppliers quote → compare totals and delivery → accept, then record quote_accepted once and verify RFQ, quote versions, unit price, freight, tax, valid until against the submitted or source record.
- TC-009-2 **Negative** · Given the RFQ and quotes screen, when the exception occurs, then request revision if terms differ.
- TC-009-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify at expiry reject, just before allow.
- TC-009-4 **Permission** · Given a signed-out visitor, when requesting private RFQ and quotes details, then require sign-in and return no private fields.
- TC-009-5 **Security** · Given an unrelated member, when substituting a foreign private ID in RFQ and quotes, then disclose no private fields, change no business data and record denial.
- TC-009-6 **Concurrency** · Given two clients on one version, when POST /rfqs/{id}/accept runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-009-7 **Recovery** · Given a lost response, when retrying POST /rfqs/{id}/accept with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-010 · E-J · Orders

As a buyer, I want to issue a purchase order, so that I can preserve agreed terms.

Objective — preserve agreed terms. Should · M · V1. See the status table. Precondition — buyer with eligible source records from I or an isolated test fixture.

PR-010 · One order per accepted quote, no settlement.

**UI-J and main flow** · Review accepted snapshot → issue PO → supplier acknowledges. Show the current state, permitted next action and inline validation.

**API-J** · `POST /orders` (proposed focal operation). Data includes accepted quote ID, immutable terms, PO number. Emit `order_issued` with scoped IDs.

**Alternative and errors** · return original PO for duplicate. Boundary case — zero accepted quotes blocks issue. On timeout reload authoritative state before retry.

**Dependencies** · I (module letters). **Measure** · unique POs per acceptance, weekly by organization and cohort.

- TC-010-1 **Positive** · Given an eligible buyer, when completing Review accepted snapshot → issue PO → supplier acknowledges, then record order_issued once and verify accepted quote ID, immutable terms, PO number against the submitted or source record.
- TC-010-2 **Negative** · Given the Orders screen, when the exception occurs, then return original PO for duplicate.
- TC-010-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero accepted quotes blocks issue.
- TC-010-4 **Permission** · Given a signed-out visitor, when requesting private Orders details, then require sign-in and return no private fields.
- TC-010-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Orders, then disclose no private fields, change no business data and record denial.
- TC-010-6 **Concurrency** · Given two clients on one version, when POST /orders runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-010-7 **Recovery** · Given a lost response, when retrying POST /orders with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-011 · E-K · Subscriptions

As a billing owner, I want to change listing capacity, so that I can publish more items within budget.

Objective — publish more items within budget. Must · L · MVP. See the status table. Precondition — billing owner with eligible source records from B or an isolated test fixture.

PR-011 · Only trusted confirmation changes capacity, ignore duplicate or older callbacks.

**UI-K and main flow** · Choose Pro → confirm sandbox payment → inspect usage → upgrade → cancel immediately in sandbox. Show the current state, permitted next action and inline validation.

**API-K** · `POST /subscriptions` (proposed focal operation). Data includes plan version, event ID, period, usage. Emit `plan_activated` with scoped IDs.

**Alternative and errors** · failed renewal shows retry and preserves paid-through access. Boundary case — 2/20/100 allowed, next publication denied. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · confirmed plans with correct quota, weekly by organization and cohort.

- TC-011-1 **Positive** · Given an eligible billing owner, when completing Choose Pro → confirm sandbox payment → inspect usage → upgrade → cancel immediately in sandbox, then record plan_activated once and verify plan version, event ID, period, usage against the submitted or source record.
- TC-011-2 **Negative** · Given the Subscriptions screen, when the exception occurs, then failed renewal shows retry and preserves paid-through access.
- TC-011-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify 2/20/100 allowed, next publication denied.
- TC-011-4 **Permission** · Given a signed-out visitor, when requesting private Subscriptions details, then require sign-in and return no private fields.
- TC-011-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Subscriptions, then disclose no private fields, change no business data and record denial.
- TC-011-6 **Concurrency** · Given two clients on one version, when POST /subscriptions runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-011-7 **Recovery** · Given a lost response, when retrying POST /subscriptions with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-012 · E-L · Managed advertising

As a campaign manager, I want to prepare a proposal, so that I can obtain spending authority.

Objective — obtain spending authority. Must · L · MVP. See the status table. Precondition — campaign manager with eligible source records from B or an isolated test fixture.

PR-012 · No self-approval or external spend, changes invalidate approval.

**UI-L and main flow** · Customer requests → manager reviews → proposes → owner approves version → manager activates simulation. Show the current state, permitted next action and inline validation.

**API-L** · `POST /campaigns` (proposed focal operation). Data includes budget, fee, dates, approval version. Emit `campaign_activated` with scoped IDs.

**Alternative and errors** · cancel stops future simulated activity. Boundary case — zero or negative media budget rejected. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · approved simulations started, weekly by organization and cohort.

- TC-012-1 **Positive** · Given an eligible campaign manager, when completing Customer requests → manager reviews → proposes → owner approves version → manager activates simulation, then record campaign_activated once and verify budget, fee, dates, approval version against the submitted or source record.
- TC-012-2 **Negative** · Given the Managed advertising screen, when the exception occurs, then cancel stops future simulated activity.
- TC-012-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero or negative media budget rejected.
- TC-012-4 **Permission** · Given a signed-out visitor, when requesting private Managed advertising details, then require sign-in and return no private fields.
- TC-012-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Managed advertising, then disclose no private fields, change no business data and record denial.
- TC-012-6 **Concurrency** · Given two clients on one version, when POST /campaigns runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-012-7 **Recovery** · Given a lost response, when retrying POST /campaigns with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-013 · E-M · Advertising reports

As a campaign owner, I want to review simulated performance, so that I can assess the proposal.

Objective — assess the proposal. Must · M · MVP. See the status table. Precondition — campaign owner with eligible source records from L or an isolated test fixture.

PR-013 · Label simulated data and reject clicks above impressions or spend above cap.

**UI-M and main flow** · Enter sandbox counts as manager → reconcile → owner opens report. Show the current state, permitted next action and inline validation.

**API-M** · `GET /campaigns/{id}/report` (proposed focal operation). Data includes day, impressions, clicks, simulated cost. Emit `report_viewed` with scoped IDs.

**Alternative and errors** · show unavailable CTR without impressions. Boundary case — exact budget accepted, extra paise blocked. On timeout reload authoritative state before retry.

**Dependencies** · L (module letters). **Measure** · reports reconciled, weekly by organization and cohort.

- TC-013-1 **Positive** · Given an eligible campaign owner, when completing Enter sandbox counts as manager → reconcile → owner opens report, then record report_viewed once and verify day, impressions, clicks, simulated cost against the submitted or source record.
- TC-013-2 **Negative** · Given the Advertising reports screen, when the exception occurs, then show unavailable CTR without impressions.
- TC-013-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify exact budget accepted, extra paise blocked.
- TC-013-4 **Permission** · Given a signed-out visitor, when requesting private Advertising reports details, then require sign-in and return no private fields.
- TC-013-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Advertising reports, then disclose no private fields, change no business data and record denial.
- TC-013-6 **Concurrency** · Given two clients on one version, when GET /campaigns/{id}/report runs concurrently, then each result reflects a complete authorized snapshot.
- TC-013-7 **Recovery** · Given a lost response, when retrying GET /campaigns/{id}/report with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-014 · E-N · Communications

As a member, I want to see updates in my inbox, so that I can respond before deadlines.

Objective — respond before deadlines. Should · M · V1. See the status table. Precondition — member with eligible source records from B or an isolated test fixture.

PR-014 · Only recipient sees notice and target permissions are rechecked.

**UI-N and main flow** · Receive in-app notice → open authorized record → mark read. Show the current state, permitted next action and inline validation.

**API-N** · `PATCH /notices/{id}` (proposed focal operation). Data includes recipient, source, read time. Emit `notice_read` with scoped IDs.

**Alternative and errors** · removed target shows unavailable. Boundary case — second read preserves first timestamp. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · notices opened, weekly by organization and cohort.

- TC-014-1 **Positive** · Given an eligible member, when completing Receive in-app notice → open authorized record → mark read, then record notice_read once and verify recipient, source, read time against the submitted or source record.
- TC-014-2 **Negative** · Given the Communications screen, when the exception occurs, then removed target shows unavailable.
- TC-014-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify second read preserves first timestamp.
- TC-014-4 **Permission** · Given a signed-out visitor, when requesting private Communications details, then require sign-in and return no private fields.
- TC-014-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Communications, then disclose no private fields, change no business data and record denial.
- TC-014-6 **Concurrency** · Given two clients on one version, when PATCH /notices/{id} runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-014-7 **Recovery** · Given a lost response, when retrying PATCH /notices/{id} with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-015 · E-O · Business analytics

As a business owner, I want to measure qualified demand, so that I can decide whether to renew.

Objective — decide whether to renew. Must · M · MVP. See the status table. Precondition — business owner with eligible source records from H or an isolated test fixture.

PR-015 · Deduplicate by source and exclude test activity in live view.

**UI-O and main flow** · Choose week → inspect funnel → drill into leads. Show the current state, permitted next action and inline validation.

**API-O** · `GET /metrics` (proposed focal operation). Data includes org, event ID, time, source. Emit `funnel_viewed` with scoped IDs.

**Alternative and errors** · show separate sandbox preview. Boundary case — end instant belongs to next week. On timeout reload authoritative state before retry.

**Dependencies** · H (module letters). **Measure** · counts matching CRM, weekly by organization and cohort.

- TC-015-1 **Positive** · Given an eligible business owner, when completing Choose week → inspect funnel → drill into leads, then record funnel_viewed once and verify org, event ID, time, source against the submitted or source record.
- TC-015-2 **Negative** · Given the Business analytics screen, when the exception occurs, then show separate sandbox preview.
- TC-015-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify end instant belongs to next week.
- TC-015-4 **Permission** · Given a signed-out visitor, when requesting private Business analytics details, then require sign-in and return no private fields.
- TC-015-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Business analytics, then disclose no private fields, change no business data and record denial.
- TC-015-6 **Concurrency** · Given two clients on one version, when GET /metrics runs concurrently, then each result reflects a complete authorized snapshot.
- TC-015-7 **Recovery** · Given a lost response, when retrying GET /metrics with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-016 · E-P · AI assistance

As a supplier rep, I want to review suggested replies, so that I can reduce drafting time.

Objective — reduce drafting time. Could · M · V2. See the status table. Precondition — supplier rep with eligible source records from HR or an isolated test fixture.

PR-016 · No autonomous sends or private cross-company context.

**UI-P and main flow** · Opt in → generate draft → edit → explicitly approve. Show the current state, permitted next action and inline validation.

**API-P** · `POST /drafts` (proposed focal operation). Data includes authorized context, model version, review. Emit `draft_reviewed` with scoped IDs.

**Alternative and errors** · manual drafting on provider failure. Boundary case — zero approved inputs blocks generation. On timeout reload authoritative state before retry.

**Dependencies** · HR (module letters). **Measure** · accepted drafts, weekly by organization and cohort.

- TC-016-1 **Positive** · Given an eligible supplier rep, when completing Opt in → generate draft → edit → explicitly approve, then record draft_reviewed once and verify authorized context, model version, review against the submitted or source record.
- TC-016-2 **Negative** · Given the AI assistance screen, when the exception occurs, then manual drafting on provider failure.
- TC-016-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero approved inputs blocks generation.
- TC-016-4 **Permission** · Given a signed-out visitor, when requesting private AI assistance details, then require sign-in and return no private fields.
- TC-016-5 **Security** · Given an unrelated member, when substituting a foreign private ID in AI assistance, then disclose no private fields, change no business data and record denial.
- TC-016-6 **Concurrency** · Given two clients on one version, when POST /drafts runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-016-7 **Recovery** · Given a lost response, when retrying POST /drafts with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-017 · E-Q · Super Admin

As a platform reviewer, I want to moderate suppliers, so that I can protect marketplace trust.

Objective — protect marketplace trust. Must · M · MVP. See the status table. Precondition — platform reviewer with eligible source records from CK or an isolated test fixture.

PR-017 · Require privileged role and reason, subscription view read-only.

**UI-Q and main flow** · Review proof → decide → hide listing → inspect plan → inspect audit. Show the current state, permitted next action and inline validation.

**API-Q** · `POST /moderation` (proposed focal operation). Data includes actor, reason, target, before and after. Emit `moderation_recorded` with scoped IDs.

**Alternative and errors** · restore after appeal with new audit entry. Boundary case — empty reason rejected. On timeout reload authoritative state before retry.

**Dependencies** · CK (module letters). **Measure** · decisions with audit trail, weekly by organization and cohort.

- TC-017-1 **Positive** · Given an eligible platform reviewer, when completing Review proof → decide → hide listing → inspect plan → inspect audit, then record moderation_recorded once and verify actor, reason, target, before and after against the submitted or source record.
- TC-017-2 **Negative** · Given the Super Admin screen, when the exception occurs, then restore after appeal with new audit entry.
- TC-017-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify empty reason rejected.
- TC-017-4 **Permission** · Given a signed-out visitor, when requesting private Super Admin details, then require sign-in and return no private fields.
- TC-017-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Super Admin, then disclose no private fields, change no business data and record denial.
- TC-017-6 **Concurrency** · Given two clients on one version, when POST /moderation runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-017-7 **Recovery** · Given a lost response, when retrying POST /moderation with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-018 · E-R · Trust and security

As a security reviewer, I want to detect forbidden access, so that I can protect private records.

Objective — protect private records. Must · L · MVP. See the status table. Precondition — security reviewer with eligible source records from – or an isolated test fixture.

PR-018 · Check membership and object rights on every read and write, conceal foreign existence.

**UI-R and main flow** · A requests B record → refuse → inspect restricted event. Show the current state, permitted next action and inline validation.

**API-R** · `GET /security-events` (proposed focal operation). Data includes actor, scope, request ID, outcome. Emit `access_denied` with scoped IDs.

**Alternative and errors** · deny even if logging fails and alert operations. Boundary case — first request after membership removal denied. On timeout reload authoritative state before retry.

**Dependencies** · – (module letters). **Measure** · denials with evidence, weekly by organization and cohort.

- TC-018-1 **Positive** · Given an eligible security reviewer, when completing A requests B record → refuse → inspect restricted event, then record access_denied once and verify actor, scope, request ID, outcome against the submitted or source record.
- TC-018-2 **Negative** · Given the Trust and security screen, when the exception occurs, then deny even if logging fails and alert operations.
- TC-018-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify first request after membership removal denied.
- TC-018-4 **Permission** · Given a signed-out visitor, when requesting private Trust and security details, then require sign-in and return no private fields.
- TC-018-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Trust and security, then disclose no private fields, change no business data and record denial.
- TC-018-6 **Concurrency** · Given two clients on one version, when GET /security-events runs concurrently, then each result reflects a complete authorized snapshot.
- TC-018-7 **Recovery** · Given a lost response, when retrying GET /security-events with the same request key, then return the authorized current outcome without duplicate records or counted events.

## US-019 · E-S · Integrations

As a integration owner, I want to retry delivery safely, so that I can avoid duplicate exports.

Objective — avoid duplicate exports. Should · M · V1. See the status table. Precondition — integration owner with eligible source records from BR or an isolated test fixture.

PR-019 · Allowlisted targets only, back off on 429 and stop on revoked grant.

**UI-S and main flow** · Authorize destination → queue export → inspect attempts → replay. Show the current state, permitted next action and inline validation.

**API-S** · `POST /exports` (proposed focal operation). Data includes scope, destination, retry key, attempt. Emit `export_attempted` with scoped IDs.

**Alternative and errors** · quarantine after retry exhaustion. Boundary case — third failure stops automatic retries. On timeout reload authoritative state before retry.

**Dependencies** · BR (module letters). **Measure** · exports delivered once, weekly by organization and cohort.

- TC-019-1 **Positive** · Given an eligible integration owner, when completing Authorize destination → queue export → inspect attempts → replay, then record export_attempted once and verify scope, destination, retry key, attempt against the submitted or source record.
- TC-019-2 **Negative** · Given the Integrations screen, when the exception occurs, then quarantine after retry exhaustion.
- TC-019-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify third failure stops automatic retries.
- TC-019-4 **Permission** · Given a signed-out visitor, when requesting private Integrations details, then require sign-in and return no private fields.
- TC-019-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Integrations, then disclose no private fields, change no business data and record denial.
- TC-019-6 **Concurrency** · Given two clients on one version, when POST /exports runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-019-7 **Recovery** · Given a lost response, when retrying POST /exports with the same request key, then return the authorized current outcome without duplicate records or counted events.
