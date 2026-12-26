# M · Advertising reports · J5

## Decision

BR-013 · The campaign owner needs to review simulated performance. Without this capability they may struggle to assess the proposal. This pain is a hypothesis from the brief’s module M. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-013 before broad rollout.

As a campaign owner, I want to review simulated performance, so that I can assess the proposal.

## Contract

PR-013 · Label simulated data and reject clicks above impressions or spend above cap.

**UI-M and main flow** · Enter sandbox counts as manager → reconcile → owner opens report. Show the current state, permitted next action and inline validation.

**API-M** · `GET /campaigns/{id}/report` (proposed focal operation). Data includes day, impressions, clicks, simulated cost. Emit `report_viewed` with scoped IDs.

**Alternative and errors** · show unavailable CTR without impressions. Boundary case — exact budget accepted, extra paise blocked. On timeout reload authoritative state before retry.

**Dependencies** · L (module letters). **Measure** · reports reconciled, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-013-1 **Positive** · Given an eligible campaign owner, when completing Enter sandbox counts as manager → reconcile → owner opens report, then record report_viewed once and verify day, impressions, clicks, simulated cost against the submitted or source record.
- TC-013-2 **Negative** · Given the Advertising reports screen, when the exception occurs, then show unavailable CTR without impressions.
- TC-013-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify exact budget accepted, extra paise blocked.
- TC-013-4 **Permission** · Given a signed-out visitor, when requesting private Advertising reports details, then require sign-in and return no private fields.
- TC-013-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Advertising reports, then disclose no private fields, change no business data and record denial.
- TC-013-6 **Concurrency** · Given two clients on one version, when GET /campaigns/{id}/report runs concurrently, then each result reflects a complete authorized snapshot.
- TC-013-7 **Recovery** · Given a lost response, when retrying GET /campaigns/{id}/report with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after L is ready. Pause on any breach of the rule above or failed reconciliation of report_viewed. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-M.
