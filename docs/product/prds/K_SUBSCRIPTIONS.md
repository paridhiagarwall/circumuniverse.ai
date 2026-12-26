# K · Subscriptions · J4 J6

## Decision

BR-011 · The billing owner needs to change listing capacity. Without this capability they may struggle to publish more items within budget. This pain is a hypothesis from the brief’s module K. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-011 before broad rollout.

As a billing owner, I want to change listing capacity, so that I can publish more items within budget.

## Contract

PR-011 · Only trusted confirmation changes capacity, ignore duplicate or older callbacks.

**UI-K and main flow** · Choose Pro → confirm sandbox payment → inspect usage → upgrade → cancel immediately in sandbox. Show the current state, permitted next action and inline validation.

**API-K** · `POST /subscriptions` (proposed focal operation). Data includes plan version, event ID, period, usage. Emit `plan_activated` with scoped IDs.

**Alternative and errors** · failed renewal shows retry and preserves paid-through access. Boundary case — 2/20/100 allowed, next publication denied. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · confirmed plans with correct quota, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-011-1 **Positive** · Given an eligible billing owner, when completing Choose Pro → confirm sandbox payment → inspect usage → upgrade → cancel immediately in sandbox, then record plan_activated once and verify plan version, event ID, period, usage against the submitted or source record.
- TC-011-2 **Negative** · Given the Subscriptions screen, when the exception occurs, then failed renewal shows retry and preserves paid-through access.
- TC-011-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify 2/20/100 allowed, next publication denied.
- TC-011-4 **Permission** · Given a signed-out visitor, when requesting private Subscriptions details, then require sign-in and return no private fields.
- TC-011-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Subscriptions, then disclose no private fields, change no business data and record denial.
- TC-011-6 **Concurrency** · Given two clients on one version, when POST /subscriptions runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-011-7 **Recovery** · Given a lost response, when retrying POST /subscriptions with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after B is ready. Pause on any breach of the rule above or failed reconciliation of plan_activated. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-K.
