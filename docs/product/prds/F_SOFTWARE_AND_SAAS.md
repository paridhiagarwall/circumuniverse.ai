# F · Software and SaaS · J3

## Decision

BR-006 · The software vendor needs to offer a demo. Without this capability they may struggle to capture purchase intent without shipping. This pain is a hypothesis from the brief’s module F. [GeM evidence](../../strategy/PRODUCT_STRATEGY.md) supports testing digital sourcing only. Validate with a walkthrough of US-006 before broad rollout.

As a software vendor, I want to offer a demo, so that I can capture purchase intent without shipping.

## Contract

PR-006 · Require live SaaS listing and deduplicate requests per buyer and listing per day.

**UI-F and main flow** · Publish SaaS plan → buyer selects demo → capture consent → create CRM lead. Show the current state, permitted next action and inline validation.

**API-F** · `POST /demos` (proposed focal operation). Data includes plan, buyer, consent timestamp, source. Emit `demo_requested` with scoped IDs.

**Alternative and errors** · show existing request on retry. Boundary case — second same-day request creates no extra lead. On timeout reload authoritative state before retry.

**Dependencies** · DKH (module letters). **Measure** · demos linked to one lead, weekly by organization and cohort.

Only the named actors in this flow may perform their respective actions within authorized scope. Public reads expose approved fields only. Apply [NFR-01 through 05](../NON_FUNCTIONAL_REQUIREMENTS.md).

## Acceptance

- TC-006-1 **Positive** · Given an eligible software vendor, when completing Publish SaaS plan → buyer selects demo → capture consent → create CRM lead, then record demo_requested once and verify plan, buyer, consent timestamp, source against the submitted or source record.
- TC-006-2 **Negative** · Given the Software and SaaS screen, when the exception occurs, then show existing request on retry.
- TC-006-3 **Boundary** · Given isolated fixtures, when testing the threshold, then verify second same-day request creates no extra lead.
- TC-006-4 **Permission** · Given a signed-out visitor, when requesting private Software and SaaS details, then require sign-in and return no private fields.
- TC-006-5 **Security** · Given an unrelated member, when substituting a foreign private ID in Software and SaaS, then disclose no private fields, change no business data and record denial.
- TC-006-6 **Concurrency** · Given two clients on one version, when POST /demos runs concurrently, then commit the same intent once and reject conflicting stale changes.
- TC-006-7 **Recovery** · Given a lost response, when retrying POST /demos with the same request key, then return the authorized current outcome without duplicate records or counted events.

## Release

MVP · Must. Pilot behind a module switch after DKH is ready. Pause on any breach of the rule above or failed reconciliation of demo_requested. Exclude live external actions. After pilot, investigate whether repeated exceptions justify guided recovery on UI-F.
