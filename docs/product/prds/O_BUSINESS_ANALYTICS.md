# O · Business analytics · J1 J4

## Decision

BR-015 · The business owner needs to measure qualified demand. Without this capability they may struggle to decide whether to renew. This pain is a hypothesis from the brief’s module O. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-015 before broad rollout.

As a business owner, I want to measure qualified demand, so that I can decide whether to renew.

## Contract

PR-015 · Deduplicate by source and exclude test activity in live view.

**UI-O and main flow** · Choose week → inspect funnel → drill into leads. Show the current state, permitted next action and inline validation.

**API-O** · `GET /metrics` (proposed focal operation). Data includes org, event ID, time, source. Emit `funnel_viewed` with scoped IDs.

**Alternative and errors** · show separate sandbox preview. Boundary case — end instant belongs to next week. On timeout reload authoritative state before retry.

**Dependencies** · H (module letters). **Measure** · counts matching CRM, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-015-1 **Positive** · Given an eligible business owner, when completing Choose week → inspect funnel → drill into leads, then record funnel_viewed once and verify org, event ID, time, source against the submitted or source record.
- TC-015-2 **Negative** · Given the Business analytics screen, when the exception occurs, then show separate sandbox preview.
- TC-015-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify end instant belongs to next week.
- TC-015-4 **Permission** · Given a signed-out visitor, when requesting private Business analytics details, then require sign-in and return no private fields.
- TC-015-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Business analytics, then disclose no private fields, change no business data and record denial.
- TC-015-6 **Concurrency** · Given two clients on one version, when GET /metrics runs concurrently, then each result reflects a complete authorized snapshot.
- TC-015-7 **Recovery** · Given a lost response, when retrying GET /metrics with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after H is ready. Pause on any breach of the rule above or failed reconciliation of funnel_viewed. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-O.
