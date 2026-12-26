# C · Business verification · J1 J3 J6

## Decision

BR-003 · The supplier owner needs to submit company evidence. Without this capability they may struggle to earn publication rights. This pain is a hypothesis from the brief’s module C. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-003 before broad rollout.

As a supplier owner, I want to submit company evidence, so that I can earn publication rights.

## Contract

PR-003 · Reject duplicate IDs and non-PDF or mismatched content before review.

**UI-C and main flow** · Enter business ID → upload proof → submit → independent admin decides. Show the current state, permitted next action and inline validation.

**API-C** · `POST /businesses` (proposed focal operation). Data includes normalized ID, private file, review reason. Emit `business_reviewed` with scoped IDs.

**Alternative and errors** · return rejection reason for resubmission. Boundary case — 5 MiB accepted, one extra byte refused. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · approvals within two days, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-003-1 **Positive** · Given an eligible supplier owner, when completing Enter business ID → upload proof → submit → independent admin decides, then record business_reviewed once and verify normalized ID, private file, review reason against the submitted or source record.
- TC-003-2 **Negative** · Given the Business verification screen, when the exception occurs, then return rejection reason for resubmission.
- TC-003-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify 5 MiB accepted, one extra byte refused.
- TC-003-4 **Permission** · Given a signed-out visitor, when requesting private Business verification details, then require sign-in and return no private fields.
- TC-003-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Business verification, then disclose no private fields, change no business data and record denial.
- TC-003-6 **Concurrency** · Given two clients on one version, when POST /businesses runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-003-7 **Recovery** · Given a lost response, when retrying POST /businesses with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after B is ready. Pause on any breach of the rule above or failed reconciliation of business_reviewed. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-C.
