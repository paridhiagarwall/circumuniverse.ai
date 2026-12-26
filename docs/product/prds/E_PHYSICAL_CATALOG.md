# E · Physical catalog · J1 J4

## Decision

BR-005 · The store owner needs to publish a corrugated box SKU. Without this capability they may struggle to attract precise inquiries. This pain is a hypothesis from the brief’s module E. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-005 before broad rollout.

As a store owner, I want to publish a corrugated box SKU, so that I can attract precise inquiries.

## Contract

PR-005 · Require positive integer MOQ, nonnegative INR price and available shared quota.

**UI-E and main flow** · Draft SKU → enter unit and MOQ → preview → publish. Show the current state, permitted next action and inline validation.

**API-E** · `POST /products` (proposed focal operation). Data includes SKU, MOQ, price in paise, currency. Emit `product_published` with scoped IDs.

**Alternative and errors** · keep invalid draft private. Boundary case — MOQ 1 passes, 0 fails. On timeout reload authoritative state before retry.

**Dependencies** · DK (module letters). **Measure** · stores with live SKU, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-005-1 **Positive** · Given an eligible store owner, when completing Draft SKU → enter unit and MOQ → preview → publish, then record product_published once and verify SKU, MOQ, price in paise, currency against the submitted or source record.
- TC-005-2 **Negative** · Given the Physical catalog screen, when the exception occurs, then keep invalid draft private.
- TC-005-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify MOQ 1 passes, 0 fails.
- TC-005-4 **Permission** · Given a signed-out visitor, when requesting private Physical catalog details, then require sign-in and return no private fields.
- TC-005-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Physical catalog, then disclose no private fields, change no business data and record denial.
- TC-005-6 **Concurrency** · Given two clients on one version, when POST /products runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-005-7 **Recovery** · Given a lost response, when retrying POST /products with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after DK is ready. Pause on any breach of the rule above or failed reconciliation of product_published. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-E.
