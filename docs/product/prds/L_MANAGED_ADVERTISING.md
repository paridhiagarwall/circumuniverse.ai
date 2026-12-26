# L · Managed advertising · J5

## Decision

BR-012 · The campaign manager needs to prepare a proposal. Without this capability they may struggle to obtain spending authority. This pain is a hypothesis from the brief’s module L. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-012 before broad rollout.

As a campaign manager, I want to prepare a proposal, so that I can obtain spending authority.

## Contract

PR-012 · No self-approval or external spend, changes invalidate approval.

**UI-L and main flow** · Customer requests → manager reviews → proposes → owner approves version → manager activates simulation. Show the current state, permitted next action and inline validation.

**API-L** · `POST /campaigns` (proposed focal operation). Data includes budget, fee, dates, approval version. Emit `campaign_activated` with scoped IDs.

**Alternative and errors** · cancel stops future simulated activity. Boundary case — zero or negative media budget rejected. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · approved simulations started, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-012-1 **Positive** · Given an eligible campaign manager, when completing Customer requests → manager reviews → proposes → owner approves version → manager activates simulation, then record campaign_activated once and verify budget, fee, dates, approval version against the submitted or source record.
- TC-012-2 **Negative** · Given the Managed advertising screen, when the exception occurs, then cancel stops future simulated activity.
- TC-012-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero or negative media budget rejected.
- TC-012-4 **Permission** · Given a signed-out visitor, when requesting private Managed advertising details, then require sign-in and return no private fields.
- TC-012-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Managed advertising, then disclose no private fields, change no business data and record denial.
- TC-012-6 **Concurrency** · Given two clients on one version, when POST /campaigns runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-012-7 **Recovery** · Given a lost response, when retrying POST /campaigns with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after B is ready. Pause on any breach of the rule above or failed reconciliation of campaign_activated. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-L.
