# I · RFQ and quotes · J2

## Decision

BR-009 · The buyer needs to compare supplier offers. Without this capability they may struggle to select one viable quote. This pain is a hypothesis from the brief’s module I. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-009 before broad rollout.

As a buyer, I want to compare supplier offers, so that I can select one viable quote.

## Contract

PR-009 · Only author accepts one current unexpired INR quote atomically, suppliers see own bids only.

**UI-I and main flow** · Post quantity and due date → invited suppliers quote → compare totals and delivery → accept. Show the current state, permitted next action and inline validation.

**API-I** · `POST /rfqs/{id}/accept` (proposed focal operation). Data includes RFQ, quote versions, unit price, freight, tax, valid until. Emit `quote_accepted` with scoped IDs.

**Alternative and errors** · request revision if terms differ. Boundary case — at expiry reject, just before allow. On timeout reload authoritative state before retry.

**Dependencies** · BC (module letters). **Measure** · RFQs with two valid bids, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-009-1 **Positive** · Given an eligible buyer, when completing Post quantity and due date → invited suppliers quote → compare totals and delivery → accept, then record quote_accepted once and verify RFQ, quote versions, unit price, freight, tax, valid until against the submitted or source record.
- TC-009-2 **Negative** · Given the RFQ and quotes screen, when the exception occurs, then request revision if terms differ.
- TC-009-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify at expiry reject, just before allow.
- TC-009-4 **Permission** · Given a signed-out visitor, when requesting private RFQ and quotes details, then require sign-in and return no private fields.
- TC-009-5 **Security** · Given an unrelated member, when substituting a foreign private ID in RFQ and quotes, then disclose no private fields, change no business data and record denial.
- TC-009-6 **Concurrency** · Given two clients on one version, when POST /rfqs/{id}/accept runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-009-7 **Recovery** · Given a lost response, when retrying POST /rfqs/{id}/accept with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after BC is ready. Pause on any breach of the rule above or failed reconciliation of quote_accepted. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-I.
