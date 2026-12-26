# R · Trust and security · J7

## Decision

BR-018 · The security reviewer needs to detect forbidden access. Without this capability they may struggle to protect private records. This pain is a hypothesis from the brief’s module R. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-018 before broad rollout.

As a security reviewer, I want to detect forbidden access, so that I can protect private records.

## Contract

PR-018 · Check membership and object rights on every read and write, conceal foreign existence.

**UI-R and main flow** · A requests B record → refuse → inspect restricted event. Show the current state, permitted next action and inline validation.

**API-R** · `GET /security-events` (proposed focal operation). Data includes actor, scope, request ID, outcome. Emit `access_denied` with scoped IDs.

**Alternative and errors** · deny even if logging fails and alert operations. Boundary case — first request after membership removal denied. On timeout reload authoritative state before retry.

**Dependencies** · – (module letters). **Measure** · denials with evidence, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-018-1 **Positive** · Given an eligible security reviewer, when completing A requests B record → refuse → inspect restricted event, then record access_denied once and verify actor, scope, request ID, outcome against the submitted or source record.
- TC-018-2 **Negative** · Given the Trust and security screen, when the exception occurs, then deny even if logging fails and alert operations.
- TC-018-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify first request after membership removal denied.
- TC-018-4 **Permission** · Given a signed-out visitor, when requesting private Trust and security details, then require sign-in and return no private fields.
- TC-018-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Trust and security, then disclose no private fields, change no business data and record denial.
- TC-018-6 **Concurrency** · Given two clients on one version, when GET /security-events runs concurrently, then each result reflects a complete authorized snapshot.
- TC-018-7 **Recovery** · Given a lost response, when retrying GET /security-events with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after – is ready. Pause on any breach of the rule above or failed reconciliation of access_denied. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-R.
