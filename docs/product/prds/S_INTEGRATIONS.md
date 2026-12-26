# S · Integrations · J5

## Decision

BR-019 · The integration owner needs to retry delivery safely. Without this capability they may struggle to avoid duplicate exports. This pain is a hypothesis from the brief’s module S. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-019 before broad rollout.

As a integration owner, I want to retry delivery safely, so that I can avoid duplicate exports.

## Contract

PR-019 · Allowlisted targets only, back off on 429 and stop on revoked grant.

**UI-S and main flow** · Authorize destination → queue export → inspect attempts → replay. Show the current state, permitted next action and inline validation.

**API-S** · `POST /exports` (proposed focal operation). Data includes scope, destination, retry key, attempt. Emit `export_attempted` with scoped IDs.

**Alternative and errors** · quarantine after retry exhaustion. Boundary case — third failure stops automatic retries. On timeout reload authoritative state before retry.

**Dependencies** · BR (module letters). **Measure** · exports delivered once, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-019-1 **Positive** · Given an eligible integration owner, when completing Authorize destination → queue export → inspect attempts → replay, then record export_attempted once and verify scope, destination, retry key, attempt against the submitted or source record.
- TC-019-2 **Negative** · Given the Integrations screen, when the exception occurs, then quarantine after retry exhaustion.
- TC-019-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify third failure stops automatic retries.
- TC-019-4 **Permission** · Given a signed-out visitor, when requesting private Integrations details, then require sign-in and return no private fields.
- TC-019-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Integrations, then disclose no private fields, change no business data and record denial.
- TC-019-6 **Concurrency** · Given two clients on one version, when POST /exports runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-019-7 **Recovery** · Given a lost response, when retrying POST /exports with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

V1 · Should. Pilot behind a module switch after BR is ready. Pause on any breach of the rule above or failed reconciliation of export_attempted. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-S.
