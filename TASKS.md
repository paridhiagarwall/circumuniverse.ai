# Delivery backlog

Completed locally
- [x] Audit, research, strategy, requirements, data model and source-scoped security review
- [x] Pilot trading loop, plans, manual sponsorship and role-based synthetic data
- [x] API, browser and legacy verification. See docs/qa/RESULTS.md.

Next milestones
- [x] Local database isolation, manual evidence, confirmation, consent, invitations, revocation, recovery and privileged codes.
- [x] Session expiry, retry, concurrency, mobile keyboard smoke, coverage thresholds and restore rehearsal.
- [x] Signed local billing simulator, replay and reconciliation, manual renewal and refund.
- [x] Replace vulnerable runtime image and verify it with hosted container/browser and full image checks.
- [x] Bound private feeds and add encrypted, retryable local account-message delivery.
- [x] Verify container remediation and hosted checks for PR #381.
- [x] Separate marketplace/authentication privileges and add independent MFA enrollment, recovery codes and factor replacement.
- [x] Verify merged authentication milestone CI on main.
- [x] Add controlled SMTP transport, encrypted token expiry and loopback delivery checks.
- [x] Prepare offline Razorpay API/signature contracts and isolated payment reconciliation tests.
- [x] Wire owner checkout UI/API, signed webhook ingress and separate worker; revoke direct runtime entitlement updates and enforce database payment mode.
- [ ] P0 Validate credentials against Razorpay test mode on reviewed staging ingress. Complete external email validation, operator reconciliation, subscription lifecycle and remaining gates in BLOCKERS.md.
- [ ] P1 Add quote revision and buyer decision reminders. Pilot once consent and legal review allow outreach.
- [ ] P1 Add retained messaging, notifications, accessible localization, cursor pagination, partial refunds and validated ROI attribution.
- [ ] P2 Evaluate AI, exports and country expansion only after observing paid renewals. See docs/product/PRODUCT_ROADMAP.md.

Website
- [x] Public website, demos, themes, motion control, fallback, events and cross-browser checks.
- [x] Quote revision, messaging, notifications, ratings, saved suppliers, suspension and data download.
- [ ] Measure the home page on real phones and settle its mobile score.
- [ ] Add approved privacy policy, terms and a contact channel. Then set `GROWTH_SITE_URL` to allow indexing.
- [ ] Review with people who use screen readers.
- [ ] Run the container job with the new build files.

Phase 3
- [x] All modules in the [task list](docs/agent-team/TASK_DEPENDENCIES.md), security review and independent QA review.
- [ ] Owner: approve the push, then run the GitHub workflow.
- [x] Deploy a protected preview on a separate Supabase project.
- [ ] Finish the checks that the [Supabase](docs/qa/SUPABASE_TEST_REPORT.md) and [Vercel](docs/qa/VERCEL_TEST_REPORT.md) reports list as not run.
- [ ] Owner: decide whether to remove the accidental production deployment.
- [ ] Owner: supply Razorpay test keys and website approval. Then build plan changes and cancellation at the provider (G-14).
- [ ] Owner: decide prices, trial length, refund policy and retention periods.
- [ ] Check QA-15 on real Safari.
- [ ] Interviews: ask about people in several companies (G-24) and companies that buy and sell (G-25).
- [ ] Add a search index before 10,000 products.
