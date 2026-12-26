# N · Communications · J1 J2

## Decision

BR-014 · The member needs to see updates in my inbox. Without this capability they may struggle to respond before deadlines. This pain is a hypothesis from the brief’s module N. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-014 before broad rollout.

As a member, I want to see updates in my inbox, so that I can respond before deadlines.

## Contract

PR-014 · Only recipient sees notice and target permissions are rechecked.

**UI-N and main flow** · Receive in-app notice → open authorized record → mark read. Show the current state, permitted next action and inline validation.

**API-N** · `PATCH /notices/{id}` (proposed focal operation). Data includes recipient, source, read time. Emit `notice_read` with scoped IDs.

**Alternative and errors** · removed target shows unavailable. Boundary case — second read preserves first timestamp. On timeout reload authoritative state before retry.

**Dependencies** · B (module letters). **Measure** · notices opened, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-014-1 **Positive** · Given an eligible member, when completing Receive in-app notice → open authorized record → mark read, then record notice_read once and verify recipient, source, read time against the submitted or source record.
- TC-014-2 **Negative** · Given the Communications screen, when the exception occurs, then removed target shows unavailable.
- TC-014-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify second read preserves first timestamp.
- TC-014-4 **Permission** · Given a signed-out visitor, when requesting private Communications details, then require sign-in and return no private fields.
- TC-014-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Communications, then disclose no private fields, change no business data and record denial.
- TC-014-6 **Concurrency** · Given two clients on one version, when PATCH /notices/{id} runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-014-7 **Recovery** · Given a lost response, when retrying PATCH /notices/{id} with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

V1 · Should. Pilot behind a module switch after B is ready. Pause on any breach of the rule above or failed reconciliation of notice_read. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-N.
