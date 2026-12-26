# H · Lead management · J1 J3

## Decision

BR-008 · The supplier rep needs to qualify an inquiry. Without this capability they may struggle to focus follow-up on real demand. This pain is a hypothesis from the brief’s module H. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-008 before broad rollout.

As a supplier rep, I want to qualify an inquiry, so that I can focus follow-up on real demand.

## Contract

PR-008 · Merge normalized contacts within organization while preserving distinct needs.

**UI-H and main flow** · Open inbox → confirm need and contact permission → assign → qualify. Show the current state, permitted next action and inline validation.

**API-H** · `PATCH /leads/{id}` (proposed focal operation). Data includes source ID, contact key, stage, assignee. Emit `lead_qualified` with scoped IDs.

**Alternative and errors** · disqualify with reason. Boundary case — missing permission blocks qualification. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · distinct qualified needs, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-008-1 **Positive** · Given an eligible supplier rep, when completing Open inbox → confirm need and contact permission → assign → qualify, then record lead_qualified once and verify source ID, contact key, stage, assignee against the submitted or source record.
- TC-008-2 **Negative** · Given the Lead management screen, when the exception occurs, then disqualify with reason.
- TC-008-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify missing permission blocks qualification.
- TC-008-4 **Permission** · Given a signed-out visitor, when requesting private Lead management details, then require sign-in and return no private fields.
- TC-008-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Lead management, then disclose no private fields, change no business data and record denial.
- TC-008-6 **Concurrency** · Given two clients on one version, when PATCH /leads/{id} runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-008-7 **Recovery** · Given a lost response, when retrying PATCH /leads/{id} with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after B is ready. Pause on any breach of the rule above or failed reconciliation of lead_qualified. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-H.
