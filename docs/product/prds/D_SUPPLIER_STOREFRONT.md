# D · Supplier storefront · J1 J3

## Decision

BR-004 · The verified supplier needs to publish my company profile. Without this capability they may struggle to give buyers a trusted destination. This pain is a hypothesis from the brief’s module D. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-004 before broad rollout.

As a verified supplier, I want to publish my company profile, so that I can give buyers a trusted destination.

## Contract

PR-004 · Require verification and globally unique normalized slug.

**UI-D and main flow** · Preview name and district → reserve slug → publish. Show the current state, permitted next action and inline validation.

**API-D** · `POST /stores` (proposed focal operation). Data includes org, slug, description. Emit `store_published` with scoped IDs.

**Alternative and errors** · suggest alternative on collision. Boundary case — last available slug awarded once. On timeout reload authoritative state before retry.

**Dependencies** · C (module letters). **Measure** · verified firms publishing, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-004-1 **Positive** · Given an eligible verified supplier, when completing Preview name and district → reserve slug → publish, then record store_published once and verify org, slug, description against the submitted or source record.
- TC-004-2 **Negative** · Given the Supplier storefront screen, when the exception occurs, then suggest alternative on collision.
- TC-004-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify last available slug awarded once.
- TC-004-4 **Permission** · Given a signed-out visitor, when requesting private Supplier storefront details, then require sign-in and return no private fields.
- TC-004-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Supplier storefront, then disclose no private fields, change no business data and record denial.
- TC-004-6 **Concurrency** · Given two clients on one version, when POST /stores runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-004-7 **Recovery** · Given a lost response, when retrying POST /stores with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after C is ready. Pause on any breach of the rule above or failed reconciliation of store_published. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-D.
