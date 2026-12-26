# J · Orders · J2

## Decision

BR-010 · The buyer needs to issue a purchase order. Without this capability they may struggle to preserve agreed terms. This pain is a hypothesis from the brief’s module J. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-010 before broad rollout.

As a buyer, I want to issue a purchase order, so that I can preserve agreed terms.

## Contract

PR-010 · One order per accepted quote, no settlement.

**UI-J and main flow** · Review accepted snapshot → issue PO → supplier acknowledges. Show the current state, permitted next action and inline validation.

**API-J** · `POST /orders` (proposed focal operation). Data includes accepted quote ID, immutable terms, PO number. Emit `order_issued` with scoped IDs.

**Alternative and errors** · return original PO for duplicate. Boundary case — zero accepted quotes blocks issue. On timeout reload authoritative state before retry.

**Dependencies** · I (module letters). **Measure** · unique POs per acceptance, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-010-1 **Positive** · Given an eligible buyer, when completing Review accepted snapshot → issue PO → supplier acknowledges, then record order_issued once and verify accepted quote ID, immutable terms, PO number against the submitted or source record.
- TC-010-2 **Negative** · Given the Orders screen, when the exception occurs, then return original PO for duplicate.
- TC-010-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero accepted quotes blocks issue.
- TC-010-4 **Permission** · Given a signed-out visitor, when requesting private Orders details, then require sign-in and return no private fields.
- TC-010-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Orders, then disclose no private fields, change no business data and record denial.
- TC-010-6 **Concurrency** · Given two clients on one version, when POST /orders runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-010-7 **Recovery** · Given a lost response, when retrying POST /orders with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

V1 · Should. Pilot behind a module switch after I is ready. Pause on any breach of the rule above or failed reconciliation of order_issued. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-J.
