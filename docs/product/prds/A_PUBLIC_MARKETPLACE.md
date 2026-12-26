# A · Public marketplace · J1 J3

## Decision

BR-001 · The buyer needs to find local box suppliers. Without this capability they may struggle to avoid calling irrelevant sellers. This pain is a hypothesis from the brief’s module A. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-001 before broad rollout.

As a buyer, I want to find local box suppliers, so that I can avoid calling irrelevant sellers.

## Contract

PR-001 · Return only live listings from verified active stores.

**UI-A and main flow** · Search category and district → open result → inquire. Show the current state, permitted next action and inline validation.

**API-A** · `GET /search` (proposed focal operation). Data includes category, district, listing ID. Emit `search_completed` with scoped IDs.

**Alternative and errors** · empty results offer RFQ. Boundary case — suspended seller disappears on next read. On timeout reload authoritative state before retry.

**Dependencies** · DEF (module letters). **Measure** · searches with result, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-001-1 **Positive** · Given an eligible buyer, when completing Search category and district → open result → inquire, then record search_completed once and verify category, district, listing ID against the submitted or source record.
- TC-001-2 **Negative** · Given the Public marketplace screen, when the exception occurs, then empty results offer RFQ.
- TC-001-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify suspended seller disappears on next read.
- TC-001-4 **Permission** · Given a signed-out visitor, when requesting private Public marketplace details, then require sign-in and return no private fields.
- TC-001-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Public marketplace, then disclose no private fields, change no business data and record denial.
- TC-001-6 **Concurrency** · Given two clients on one version, when GET /search runs concurrently, then each result reflects a complete authorized snapshot.
- TC-001-7 **Recovery** · Given a lost response, when retrying GET /search with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after DEF is ready. Pause on any breach of the rule above or failed reconciliation of search_completed. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-A.
