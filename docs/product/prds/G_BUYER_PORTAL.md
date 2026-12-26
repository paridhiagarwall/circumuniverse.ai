# G · Buyer portal · J1

## Decision

BR-007 · The procurement buyer needs to send a specification. Without this capability they may struggle to receive relevant replies. This pain is a hypothesis from the brief’s module G. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-007 before broad rollout.

As a procurement buyer, I want to send a specification, so that I can receive relevant replies.

## Contract

PR-007 · Route only to listing owner and block self-inquiry.

**UI-G and main flow** · Open listing → enter need and deadline → consent → send. Show the current state, permitted next action and inline validation.

**API-G** · `POST /inquiries` (proposed focal operation). Data includes buyer, listing, need, due date. Emit `inquiry_sent` with scoped IDs.

**Alternative and errors** · withdraw before supplier response. Boundary case — deadline equal to now rejected. On timeout reload authoritative state before retry.

**Dependencies** · AB (module letters). **Measure** · inquiries receiving reply, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-007-1 **Positive** · Given an eligible procurement buyer, when completing Open listing → enter need and deadline → consent → send, then record inquiry_sent once and verify buyer, listing, need, due date against the submitted or source record.
- TC-007-2 **Negative** · Given the Buyer portal screen, when the exception occurs, then withdraw before supplier response.
- TC-007-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify deadline equal to now rejected.
- TC-007-4 **Permission** · Given a signed-out visitor, when requesting private Buyer portal details, then require sign-in and return no private fields.
- TC-007-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Buyer portal, then disclose no private fields, change no business data and record denial.
- TC-007-6 **Concurrency** · Given two clients on one version, when POST /inquiries runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-007-7 **Recovery** · Given a lost response, when retrying POST /inquiries with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after AB is ready. Pause on any breach of the rule above or failed reconciliation of inquiry_sent. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-G.
