# Delivery backlog

Completed locally
- [x] Audit, research, strategy, requirements, data model and source-scoped security review
- [x] Pilot trading loop, plans, manual sponsorship and role-based synthetic data
- [x] API, browser and legacy verification. See docs/qa/RESULTS.md.

Next milestones
- [ ] P0 Validate Docker and CI in a clean runner. Add coverage thresholds and independent tests for session expiry, adversarial inputs, race outcomes, replay, mobile and offline retry.
- [ ] P0 Harden membership isolation with PostgreSQL policies and restricted grants. Verify contact consent, business evidence review and rejection, recovery and admin MFA.
- [ ] P0 Add signed provider sandbox settlement, idempotency and reconciliation tests. Require explicit approval for live work.
- [ ] P1 Add structured freight, quote revision, RFQ expiry and buyer decision reminders. Pilot once consent and legal review allow outreach.
- [ ] P1 Add retained messaging, notifications, accessible localization, cursor pagination, refunds, campaign financial ledger and validated ROI attribution.
- [ ] P2 Evaluate AI, exports and country expansion only after observing paid renewals. See docs/product/PRODUCT_ROADMAP.md.
