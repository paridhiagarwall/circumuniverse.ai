# ACCEPTANCE CRITERIA

|Journey|Modules in execution order|Release evidence required|
|---|---|---|
|J1|B C D E A G H|Register supplier, verify, publish store and SKU, find as buyer, inquire, qualify once in supplier inbox|
|J2|B I|Register buyer, post RFQ, receive two independent offers, compare and accept exactly one. PO deferred to J|
|J3|B C D F A H|Register and verify vendor, publish SaaS, discover as buyer, request demo, confirm one CRM record|
|J4|B K E|Confirm Pro in sandbox, enforce 20, upgrade to Scale, retry blocked publication, cancel and check Free|
|J5|B L M|Request, review, propose, approve, activate simulation, record counts and reconcile report|
|J6|B C Q K R|Admin reviews verification, moderates listing, inspects subscription and retrieves attributed log|
|J7|R B|Use A session against B private reads and writes, deny both, verify unchanged data and restricted events|

## Additional regression gates

- TC-011-8 · Given Pro halfway through a cycle, when upgrading to Scale, then show INR 1,250 simulated difference and preserve the renewal anchor.
- TC-011-9 · Given a Jan 31 anchor and failed February renewal, when retrying after February month end, then show Free until confirmation and preserve March 31 as next anchor.
- TC-011-10 · Given a confirmed upgrade, when a prior failed callback arrives twice, then preserve Scale and one activation.
- TC-009-8 · Given two valid quotes, when two tabs accept different offers simultaneously, then exactly one wins and the other sees conflict.
- TC-018-8 · Given a deleted tenant, when restoring a prior backup, then replay deletion before reads and deny old sessions.
- TC-019-8 · Given a rate-limited destination, when retrying, then respect retry time and never duplicate delivery.


## A · Public marketplace · US-001

- TC-001-1 **Positive** · Given an eligible buyer, when completing Search category and district → open result → inquire, then record search_completed once and verify category, district, listing ID against the submitted or source record.
- TC-001-2 **Negative** · Given the Public marketplace screen, when the exception occurs, then empty results offer RFQ.
- TC-001-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify suspended seller disappears on next read.
- TC-001-4 **Permission** · Given a signed-out visitor, when requesting private Public marketplace details, then require sign-in and return no private fields.
- TC-001-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Public marketplace, then disclose no private fields, change no business data and record denial.
- TC-001-6 **Concurrency** · Given two clients on one version, when GET /search runs concurrently, then each result reflects a complete authorized snapshot.
- TC-001-7 **Recovery** · Given a lost response, when retrying GET /search with the same request key, then return the authorized current outcome without duplicate records or counted events.

## B · Authentication and multi-tenancy · US-002

- TC-002-1 **Positive** · Given an eligible organization owner, when completing Register → sign in → select membership → sign out, then record workspace_selected once and verify user, membership, expiry against the submitted or source record.
- TC-002-2 **Negative** · Given the Authentication and multi-tenancy screen, when the exception occurs, then expired session requires sign-in.
- TC-002-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify one remaining second valid, expiry instant denied.
- TC-002-4 **Permission** · Given a signed-out visitor, when requesting private Authentication and multi-tenancy details, then require sign-in and return no private fields.
- TC-002-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Authentication and multi-tenancy, then disclose no private fields, change no business data and record denial.
- TC-002-6 **Concurrency** · Given two clients on one version, when POST /sessions runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-002-7 **Recovery** · Given a lost response, when retrying POST /sessions with the same request key, then return the authorized current outcome without duplicate records or counted events.

## C · Business verification · US-003

- TC-003-1 **Positive** · Given an eligible supplier owner, when completing Enter business ID → upload proof → submit → independent admin decides, then record business_reviewed once and verify normalized ID, private file, review reason against the submitted or source record.
- TC-003-2 **Negative** · Given the Business verification screen, when the exception occurs, then return rejection reason for resubmission.
- TC-003-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify 5 MiB accepted, one extra byte refused.
- TC-003-4 **Permission** · Given a signed-out visitor, when requesting private Business verification details, then require sign-in and return no private fields.
- TC-003-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Business verification, then disclose no private fields, change no business data and record denial.
- TC-003-6 **Concurrency** · Given two clients on one version, when POST /businesses runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-003-7 **Recovery** · Given a lost response, when retrying POST /businesses with the same request key, then return the authorized current outcome without duplicate records or counted events.

## D · Supplier storefront · US-004

- TC-004-1 **Positive** · Given an eligible verified supplier, when completing Preview name and district → reserve slug → publish, then record store_published once and verify org, slug, description against the submitted or source record.
- TC-004-2 **Negative** · Given the Supplier storefront screen, when the exception occurs, then suggest alternative on collision.
- TC-004-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify last available slug awarded once.
- TC-004-4 **Permission** · Given a signed-out visitor, when requesting private Supplier storefront details, then require sign-in and return no private fields.
- TC-004-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Supplier storefront, then disclose no private fields, change no business data and record denial.
- TC-004-6 **Concurrency** · Given two clients on one version, when POST /stores runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-004-7 **Recovery** · Given a lost response, when retrying POST /stores with the same request key, then return the authorized current outcome without duplicate records or counted events.

## E · Physical catalog · US-005

- TC-005-1 **Positive** · Given an eligible store owner, when completing Draft SKU → enter unit and MOQ → preview → publish, then record product_published once and verify SKU, MOQ, price in paise, currency against the submitted or source record.
- TC-005-2 **Negative** · Given the Physical catalog screen, when the exception occurs, then keep invalid draft private.
- TC-005-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify MOQ 1 passes, 0 fails.
- TC-005-4 **Permission** · Given a signed-out visitor, when requesting private Physical catalog details, then require sign-in and return no private fields.
- TC-005-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Physical catalog, then disclose no private fields, change no business data and record denial.
- TC-005-6 **Concurrency** · Given two clients on one version, when POST /products runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-005-7 **Recovery** · Given a lost response, when retrying POST /products with the same request key, then return the authorized current outcome without duplicate records or counted events.

## F · Software and SaaS · US-006

- TC-006-1 **Positive** · Given an eligible software vendor, when completing Publish SaaS plan → buyer selects demo → capture consent → create CRM lead, then record demo_requested once and verify plan, buyer, consent timestamp, source against the submitted or source record.
- TC-006-2 **Negative** · Given the Software and SaaS screen, when the exception occurs, then show existing request on retry.
- TC-006-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify second same-day request creates no extra lead.
- TC-006-4 **Permission** · Given a signed-out visitor, when requesting private Software and SaaS details, then require sign-in and return no private fields.
- TC-006-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Software and SaaS, then disclose no private fields, change no business data and record denial.
- TC-006-6 **Concurrency** · Given two clients on one version, when POST /demos runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-006-7 **Recovery** · Given a lost response, when retrying POST /demos with the same request key, then return the authorized current outcome without duplicate records or counted events.

## G · Buyer portal · US-007

- TC-007-1 **Positive** · Given an eligible procurement buyer, when completing Open listing → enter need and deadline → consent → send, then record inquiry_sent once and verify buyer, listing, need, due date against the submitted or source record.
- TC-007-2 **Negative** · Given the Buyer portal screen, when the exception occurs, then withdraw before supplier response.
- TC-007-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify deadline equal to now rejected.
- TC-007-4 **Permission** · Given a signed-out visitor, when requesting private Buyer portal details, then require sign-in and return no private fields.
- TC-007-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Buyer portal, then disclose no private fields, change no business data and record denial.
- TC-007-6 **Concurrency** · Given two clients on one version, when POST /inquiries runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-007-7 **Recovery** · Given a lost response, when retrying POST /inquiries with the same request key, then return the authorized current outcome without duplicate records or counted events.

## H · Lead management · US-008

- TC-008-1 **Positive** · Given an eligible supplier rep, when completing Open inbox → confirm need and contact permission → assign → qualify, then record lead_qualified once and verify source ID, contact key, stage, assignee against the submitted or source record.
- TC-008-2 **Negative** · Given the Lead management screen, when the exception occurs, then disqualify with reason.
- TC-008-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify missing permission blocks qualification.
- TC-008-4 **Permission** · Given a signed-out visitor, when requesting private Lead management details, then require sign-in and return no private fields.
- TC-008-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Lead management, then disclose no private fields, change no business data and record denial.
- TC-008-6 **Concurrency** · Given two clients on one version, when PATCH /leads/{id} runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-008-7 **Recovery** · Given a lost response, when retrying PATCH /leads/{id} with the same request key, then return the authorized current outcome without duplicate records or counted events.

## I · RFQ and quotes · US-009

- TC-009-1 **Positive** · Given an eligible buyer, when completing Post quantity and due date → invited suppliers quote → compare totals and delivery → accept, then record quote_accepted once and verify RFQ, quote versions, unit price, freight, tax, valid until against the submitted or source record.
- TC-009-2 **Negative** · Given the RFQ and quotes screen, when the exception occurs, then request revision if terms differ.
- TC-009-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify at expiry reject, just before allow.
- TC-009-4 **Permission** · Given a signed-out visitor, when requesting private RFQ and quotes details, then require sign-in and return no private fields.
- TC-009-5 **Security** · Given an unrelated member, when substituting a foreign private ID in RFQ and quotes, then disclose no private fields, change no business data and record denial.
- TC-009-6 **Concurrency** · Given two clients on one version, when POST /rfqs/{id}/accept runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-009-7 **Recovery** · Given a lost response, when retrying POST /rfqs/{id}/accept with the same request key, then return the authorized current outcome without duplicate records or counted events.

## J · Orders · US-010

- TC-010-1 **Positive** · Given an eligible buyer, when completing Review accepted snapshot → issue PO → supplier acknowledges, then record order_issued once and verify accepted quote ID, immutable terms, PO number against the submitted or source record.
- TC-010-2 **Negative** · Given the Orders screen, when the exception occurs, then return original PO for duplicate.
- TC-010-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero accepted quotes blocks issue.
- TC-010-4 **Permission** · Given a signed-out visitor, when requesting private Orders details, then require sign-in and return no private fields.
- TC-010-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Orders, then disclose no private fields, change no business data and record denial.
- TC-010-6 **Concurrency** · Given two clients on one version, when POST /orders runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-010-7 **Recovery** · Given a lost response, when retrying POST /orders with the same request key, then return the authorized current outcome without duplicate records or counted events.

## K · Subscriptions · US-011

- TC-011-1 **Positive** · Given an eligible billing owner, when completing Choose Pro → confirm sandbox payment → inspect usage → upgrade → cancel immediately in sandbox, then record plan_activated once and verify plan version, event ID, period, usage against the submitted or source record.
- TC-011-2 **Negative** · Given the Subscriptions screen, when the exception occurs, then failed renewal shows retry and preserves paid-through access.
- TC-011-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify 2/20/100 allowed, next publication denied.
- TC-011-4 **Permission** · Given a signed-out visitor, when requesting private Subscriptions details, then require sign-in and return no private fields.
- TC-011-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Subscriptions, then disclose no private fields, change no business data and record denial.
- TC-011-6 **Concurrency** · Given two clients on one version, when POST /subscriptions runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-011-7 **Recovery** · Given a lost response, when retrying POST /subscriptions with the same request key, then return the authorized current outcome without duplicate records or counted events.

## L · Managed advertising · US-012

- TC-012-1 **Positive** · Given an eligible campaign manager, when completing Customer requests → manager reviews → proposes → owner approves version → manager activates simulation, then record campaign_activated once and verify budget, fee, dates, approval version against the submitted or source record.
- TC-012-2 **Negative** · Given the Managed advertising screen, when the exception occurs, then cancel stops future simulated activity.
- TC-012-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero or negative media budget rejected.
- TC-012-4 **Permission** · Given a signed-out visitor, when requesting private Managed advertising details, then require sign-in and return no private fields.
- TC-012-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Managed advertising, then disclose no private fields, change no business data and record denial.
- TC-012-6 **Concurrency** · Given two clients on one version, when POST /campaigns runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-012-7 **Recovery** · Given a lost response, when retrying POST /campaigns with the same request key, then return the authorized current outcome without duplicate records or counted events.

## M · Advertising reports · US-013

- TC-013-1 **Positive** · Given an eligible campaign owner, when completing Enter sandbox counts as manager → reconcile → owner opens report, then record report_viewed once and verify day, impressions, clicks, simulated cost against the submitted or source record.
- TC-013-2 **Negative** · Given the Advertising reports screen, when the exception occurs, then show unavailable CTR without impressions.
- TC-013-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify exact budget accepted, extra paise blocked.
- TC-013-4 **Permission** · Given a signed-out visitor, when requesting private Advertising reports details, then require sign-in and return no private fields.
- TC-013-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Advertising reports, then disclose no private fields, change no business data and record denial.
- TC-013-6 **Concurrency** · Given two clients on one version, when GET /campaigns/{id}/report runs concurrently, then each result reflects a complete authorized snapshot.
- TC-013-7 **Recovery** · Given a lost response, when retrying GET /campaigns/{id}/report with the same request key, then return the authorized current outcome without duplicate records or counted events.

## N · Communications · US-014

- TC-014-1 **Positive** · Given an eligible member, when completing Receive in-app notice → open authorized record → mark read, then record notice_read once and verify recipient, source, read time against the submitted or source record.
- TC-014-2 **Negative** · Given the Communications screen, when the exception occurs, then removed target shows unavailable.
- TC-014-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify second read preserves first timestamp.
- TC-014-4 **Permission** · Given a signed-out visitor, when requesting private Communications details, then require sign-in and return no private fields.
- TC-014-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Communications, then disclose no private fields, change no business data and record denial.
- TC-014-6 **Concurrency** · Given two clients on one version, when PATCH /notices/{id} runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-014-7 **Recovery** · Given a lost response, when retrying PATCH /notices/{id} with the same request key, then return the authorized current outcome without duplicate records or counted events.

## O · Business analytics · US-015

- TC-015-1 **Positive** · Given an eligible business owner, when completing Choose week → inspect funnel → drill into leads, then record funnel_viewed once and verify org, event ID, time, source against the submitted or source record.
- TC-015-2 **Negative** · Given the Business analytics screen, when the exception occurs, then show separate sandbox preview.
- TC-015-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify end instant belongs to next week.
- TC-015-4 **Permission** · Given a signed-out visitor, when requesting private Business analytics details, then require sign-in and return no private fields.
- TC-015-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Business analytics, then disclose no private fields, change no business data and record denial.
- TC-015-6 **Concurrency** · Given two clients on one version, when GET /metrics runs concurrently, then each result reflects a complete authorized snapshot.
- TC-015-7 **Recovery** · Given a lost response, when retrying GET /metrics with the same request key, then return the authorized current outcome without duplicate records or counted events.

## P · AI assistance · US-016

- TC-016-1 **Positive** · Given an eligible supplier rep, when completing Opt in → generate draft → edit → explicitly approve, then record draft_reviewed once and verify authorized context, model version, review against the submitted or source record.
- TC-016-2 **Negative** · Given the AI assistance screen, when the exception occurs, then manual drafting on provider failure.
- TC-016-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero approved inputs blocks generation.
- TC-016-4 **Permission** · Given a signed-out visitor, when requesting private AI assistance details, then require sign-in and return no private fields.
- TC-016-5 **Security** · Given an unrelated member, when substituting a foreign private ID in AI assistance, then disclose no private fields, change no business data and record denial.
- TC-016-6 **Concurrency** · Given two clients on one version, when POST /drafts runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-016-7 **Recovery** · Given a lost response, when retrying POST /drafts with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Q · Super Admin · US-017

- TC-017-1 **Positive** · Given an eligible platform reviewer, when completing Review proof → decide → hide listing → inspect plan → inspect audit, then record moderation_recorded once and verify actor, reason, target, before and after against the submitted or source record.
- TC-017-2 **Negative** · Given the Super Admin screen, when the exception occurs, then restore after appeal with new audit entry.
- TC-017-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify empty reason rejected.
- TC-017-4 **Permission** · Given a signed-out visitor, when requesting private Super Admin details, then require sign-in and return no private fields.
- TC-017-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Super Admin, then disclose no private fields, change no business data and record denial.
- TC-017-6 **Concurrency** · Given two clients on one version, when POST /moderation runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-017-7 **Recovery** · Given a lost response, when retrying POST /moderation with the same request key, then return the authorized current outcome without duplicate records or counted events.

## R · Trust and security · US-018

- TC-018-1 **Positive** · Given an eligible security reviewer, when completing A requests B record → refuse → inspect restricted event, then record access_denied once and verify actor, scope, request ID, outcome against the submitted or source record.
- TC-018-2 **Negative** · Given the Trust and security screen, when the exception occurs, then deny even if logging fails and alert operations.
- TC-018-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify first request after membership removal denied.
- TC-018-4 **Permission** · Given a signed-out visitor, when requesting private Trust and security details, then require sign-in and return no private fields.
- TC-018-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Trust and security, then disclose no private fields, change no business data and record denial.
- TC-018-6 **Concurrency** · Given two clients on one version, when GET /security-events runs concurrently, then each result reflects a complete authorized snapshot.
- TC-018-7 **Recovery** · Given a lost response, when retrying GET /security-events with the same request key, then return the authorized current outcome without duplicate records or counted events.

## S · Integrations · US-019

- TC-019-1 **Positive** · Given an eligible integration owner, when completing Authorize destination → queue export → inspect attempts → replay, then record export_attempted once and verify scope, destination, retry key, attempt against the submitted or source record.
- TC-019-2 **Negative** · Given the Integrations screen, when the exception occurs, then quarantine after retry exhaustion.
- TC-019-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify third failure stops automatic retries.
- TC-019-4 **Permission** · Given a signed-out visitor, when requesting private Integrations details, then require sign-in and return no private fields.
- TC-019-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Integrations, then disclose no private fields, change no business data and record denial.
- TC-019-6 **Concurrency** · Given two clients on one version, when POST /exports runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-019-7 **Recovery** · Given a lost response, when retrying POST /exports with the same request key, then return the authorized current outcome without duplicate records or counted events.
