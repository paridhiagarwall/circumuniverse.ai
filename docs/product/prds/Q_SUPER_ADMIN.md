# Q · Super Admin · J6

## Decision

BR-017 · The platform reviewer needs to moderate suppliers. Without this capability they may struggle to protect marketplace trust. This pain is a hypothesis from the brief’s module Q. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-017 before broad rollout.

As a platform reviewer, I want to moderate suppliers, so that I can protect marketplace trust.

## Contract

PR-017 · Require privileged role and reason, subscription view read-only.

**UI-Q and main flow** · Review proof → decide → hide listing → inspect plan → inspect audit. Show the current state, permitted next action and inline validation.

**API-Q** · `POST /moderation` (proposed focal operation). Data includes actor, reason, target, before and after. Emit `moderation_recorded` with scoped IDs.

**Alternative and errors** · restore after appeal with new audit entry. Boundary case — empty reason rejected. On timeout reload authoritative state before retry.

**Dependencies** · CK (module letters). **Measure** · decisions with audit trail, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-017-1 **Positive** · Given an eligible platform reviewer, when completing Review proof → decide → hide listing → inspect plan → inspect audit, then record moderation_recorded once and verify actor, reason, target, before and after against the submitted or source record.
- TC-017-2 **Negative** · Given the Super Admin screen, when the exception occurs, then restore after appeal with new audit entry.
- TC-017-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify empty reason rejected.
- TC-017-4 **Permission** · Given a signed-out visitor, when requesting private Super Admin details, then require sign-in and return no private fields.
- TC-017-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Super Admin, then disclose no private fields, change no business data and record denial.
- TC-017-6 **Concurrency** · Given two clients on one version, when POST /moderation runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-017-7 **Recovery** · Given a lost response, when retrying POST /moderation with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after CK is ready. Pause on any breach of the rule above or failed reconciliation of moderation_recorded. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-Q.
