# B · Authentication and multi-tenancy · J1 J2 J3 J4 J5 J6 J7

## Decision

BR-002 · The organization owner needs to register and select a workspace. Without this capability they may struggle to keep company records separate. This pain is a hypothesis from the brief’s module B. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-002 before broad rollout.

As a organization owner, I want to register and select a workspace, so that I can keep company records separate.

## Contract

PR-002 · Derive scope from active membership and revoke on logout.

**UI-B and main flow** · Register → sign in → select membership → sign out. Show the current state, permitted next action and inline validation.

**API-B** · `POST /sessions` (proposed focal operation). Data includes user, membership, expiry. Emit `workspace_selected` with scoped IDs.

**Alternative and errors** · expired session requires sign-in. Boundary case — one remaining second valid, expiry instant denied. On timeout reload authoritative state before retry.

**Dependencies** · R (module letters). **Measure** · successful sign-ins, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-002-1 **Positive** · Given an eligible organization owner, when completing Register → sign in → select membership → sign out, then record workspace_selected once and verify user, membership, expiry against the submitted or source record.
- TC-002-2 **Negative** · Given the Authentication and multi-tenancy screen, when the exception occurs, then expired session requires sign-in.
- TC-002-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify one remaining second valid, expiry instant denied.
- TC-002-4 **Permission** · Given a signed-out visitor, when requesting private Authentication and multi-tenancy details, then require sign-in and return no private fields.
- TC-002-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Authentication and multi-tenancy, then disclose no private fields, change no business data and record denial.
- TC-002-6 **Concurrency** · Given two clients on one version, when POST /sessions runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-002-7 **Recovery** · Given a lost response, when retrying POST /sessions with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after R is ready. Pause on any breach of the rule above or failed reconciliation of workspace_selected. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-B.
