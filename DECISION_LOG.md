# Pilot decisions

1. Preserve legacy work on main. Isolate runtime and data while retaining React, Vite, Express and PostgreSQL. No live migration. Legacy OTP bug and compatible lockfile updates are the intentional shared changes.
2. Test Pune corrugated packaging first. [Research](docs/research/MARKET_OPPORTUNITIES.md) is directional. Rank quote totals independently from sponsored search. Count distinct accepted orders separately from leads and payments.
3. Test supplier subscriptions at INR 0, 1499 and 3999 per month. Listing allowances 2, 20 and 100. Oldest eligible listings remain public on downgrade. A window rank improved measured search performance. Buyers are free. Simulate payment and placement only.
4. Require manual approval before buyer and supplier commerce. One organization per login in this pilot. Buyer inquiries disclose the submitting contact only. A valid campaign reference is required for placement credit.
5. Keep Node integration scenarios separate from legacy Vitest discovery. Use isolated databases with synthetic fixtures and generated credentials. No destructive operations on prior data.

6. Derive tenant and role from a PostgreSQL session lookup. Bootstrap and seed run with a separate identity. Runtime enforces growth_runtime and development/test only.
7. Confirm contact in a private local mailbox before manual business approval. Use one-time invitations for sales access. Require per-account rotating codes for platform roles.
8. Isolate the five direct Growth dependencies. Signed receipts model settlement within the simulator only. Independent provider integration requires separate verification.

9. Keep package managers in build stages and remove them from the final pinned Alpine app image. Retain full high/critical scanning without ignore rules.
10. Cap private feeds at 25 rows with keyset cursors and explicitly label page totals. Keep catalog paging unchanged. Retain query-level organization predicates and RLS.
11. Queue encrypted local account messages in the same transaction as their token digests. A separate restricted worker handles retries and expiry. This closes local crash gaps but external email delivery remains gated.

12. Use a distinct growth_auth login and pool for pre-authentication/session/factor operations. Session-derived runtime identity cannot be replaced by actor hints. Auth database credentials remain trusted.
13. Generate independent random account factors, require enrollment proof, persist one-use recovery hashes, and revoke sessions on factor changes. Platform roles cannot disable. Demo platform factors live in a separate private fixture volume unavailable to delivery.
14. Revoke shared-key-era privileged sessions once during migration 010. Preserve ordinary sessions and replacement sessions on subsequent migration runs. Migration 005 now skips its historical write predicate when the later SELECT-only policy is present.

15. Lock marketplace organization rows with FOR NO KEY UPDATE because no command changes their IDs. This preserves command serialization and permits auth audit FK key-share checks. A coordinated regression covers the reproduced member/organization deadlock.

16. Keep SMTP local by default. Explicit capture uses literal loopback only. External SMTP test mode forces a controlled recipient and verified TLS, and still requires send authorization. Expire encrypted messages with their tokens; stable SMTP Message-ID does not promise exactly-once acceptance.
17. Prepare Razorpay contracts and reconciliation with injected offline fixtures. Reject provider activation at application startup until HTTP integration, credentials, simulator privilege separation and staging evidence are complete. Do not imply provider readiness from signature fixtures. The payment worker has no automatic executable adapter.

18. Keep legacy `fixture`, offline `provider_fixture`, and credential-backed `razorpay_test` distinct. Persist the database payment mode under bootstrap control and check it in both app and worker. Refuse mode changes with billing history.
19. Revoke runtime plan/expiry/revision updates. The legacy simulator uses an atomic security-definer transition restricted to session-derived verified supplier owners in fixture databases. Provider databases reject this function.
20. Prepare one subscription per supplier with keyed checkout requests and no automatic replay of uncertain creation. Closed or uncertain subscriptions require operator review before replacement. Real test API calls require the explicit approved_test network setting; no live keys or live payments are supported.

21. Explicitly place pg_temp last in every Growth SECURITY DEFINER function search path, including older authentication and tenant functions. Schema-qualify new entitlement relations. A temporary-table regression must not replace the protected billing mode or session identity.

22. A closed subscription no longer blocks a new checkout. This replaces that part of decision 20. Uncertain and held subscriptions still need operator review.
23. Serve the public website at `/` and the workspace at `/app/` from one build. Keep one price source in `plans.js`.
24. Count website actions as daily totals without visitor identity or cookies. This gives up visitor paths and true conversion rates.
25. Keep indexing off until a public address is set at build time.

## Phase 3

26. Keep the tested custom authentication. Supabase Auth would replace working MFA, staff roles and row rules, and it adds nothing the pilot needs now.
27. Keep Growth in its own `growth` schema and roles. The existing Supabase project belongs to the legacy application and has no backups, so nothing was written there.
28. Run hosted work as one Express function with shared rate limits and a job endpoint. Supabase Realtime is not used. The inbox polls while it is visible.
29. Give each feature a module: one migration, one command file, one page file, one scenario test. Migrations keep reserved numbers so that parallel branches merge.
30. Two people must agree on sensitive staff actions: suspend, restore, role change, staff invitation with approval rights, and refund decisions by finance. A removed approver counts for seven more days.
31. Outside advertising channels run by hand. Each channel has a disabled adapter. A second staff member checks the proposal, and the customer approves budget, fee and creative before a start.
32. Show Starter and Enterprise plans as not for sale until the owner approves prices. Annual price is twelve months with no discount for the same reason.
33. A checkout that nobody paid can start over. A late payment on the old one waits for a person and never grants access by itself.
34. Order events move CRM deals. A person cannot move a deal that has an order.
35. Write engagement messages inside the product only. Email and WhatsApp channels stay off until consent, sender identity and cost are approved.
36. A command names the account that the page shows. A second sign-in in the same browser then stops the command and never saves into another business.
37. Erase the personal data of a contact that has deals, and keep the deals. A contact without deals is deleted.
38. Show the same registration answer for a new and a known address. On 28 December 2026 the owner decided to keep a new account closed until its email is confirmed. This closes SEC-07.
