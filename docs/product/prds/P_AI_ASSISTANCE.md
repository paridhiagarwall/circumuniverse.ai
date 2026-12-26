# P · AI assistance · J1

## Decision

BR-016 · The supplier rep needs to review suggested replies. Without this capability they may struggle to reduce drafting time. This pain is a hypothesis from the brief’s module P. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-016 before broad rollout.

As a supplier rep, I want to review suggested replies, so that I can reduce drafting time.

## Contract

PR-016 · No autonomous sends or private cross-company context.

**UI-P and main flow** · Opt in → generate draft → edit → explicitly approve. Show the current state, permitted next action and inline validation.

**API-P** · `POST /drafts` (proposed focal operation). Data includes authorized context, model version, review. Emit `draft_reviewed` with scoped IDs.

**Alternative and errors** · manual drafting on provider failure. Boundary case — zero approved inputs blocks generation. On timeout reload authoritative state before retry.

**Dependencies** · HR (module letters). **Measure** · accepted drafts, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-016-1 **Positive** · Given an eligible supplier rep, when completing Opt in → generate draft → edit → explicitly approve, then record draft_reviewed once and verify authorized context, model version, review against the submitted or source record.
- TC-016-2 **Negative** · Given the AI assistance screen, when the exception occurs, then manual drafting on provider failure.
- TC-016-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify zero approved inputs blocks generation.
- TC-016-4 **Permission** · Given a signed-out visitor, when requesting private AI assistance details, then require sign-in and return no private fields.
- TC-016-5 **Security** · Given an unrelated member, when substituting a foreign private ID in AI assistance, then disclose no private fields, change no business data and record denial.
- TC-016-6 **Concurrency** · Given two clients on one version, when POST /drafts runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-016-7 **Recovery** · Given a lost response, when retrying POST /drafts with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

V2 · Could. Pilot behind a module switch after HR is ready. Pause on any breach of the rule above or failed reconciliation of draft_reviewed. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-P.
