# Provider checkout wiring

This milestone connects owner checkout preparation to the payment worker and raw webhook handler. The user selected synthetic fixtures. No private credentials, provider requests, external email, live payments or deployment were used.

## Behavior

Verified supplier owners prepare Pro or Scale through POST /v1/provider_checkout with a UUID Idempotency-Key. The server derives the organization from the authenticated session and binds the intent to its configured provider plan. Body-supplied organization, provider IDs, prices and payment claims are rejected. Same-key retries return the bound intent; changed requests and parallel active checkouts are rejected. No paid access is granted by preparing or opening checkout.

The separate growth_payments worker commits a claim before subscription creation and never automatically repeats an uncertain POST. Signed events enter POST /webhooks/razorpay as raw bytes. Account/signature checks precede event enqueue, and durable event/body/payment deduplication prevents repeat settlement. The worker verifies subscription, payment and invoice binding, amount/currency and periods before applying paid access. This path still needs real-provider staging evidence.

State returns only the owner's newest 25 checkout intents and payments. Sales, anonymous accounts and other tenants cannot read these records. The UI distinguishes offline provider fixtures from real test mode, never links offline fixtures to an external checkout, and permits real test links only to validated HTTPS rzp.io URLs. Membership updates appear after processing and refresh.

## Entitlement boundary and operation

Migration 012 revokes direct runtime updates to organization plan, expiry and revision. Legacy simulator writes use apply_fixture_entitlement within the same transaction and are restricted to verified session-derived supplier owners in a fixture database. The protected billing_settings row is read-only for runtime and payment roles. App and worker refuse a mismatched mode. The bootstrap configuration script refuses switching a provider database or a database containing billing history into another mode. Migration replay preserves the selected mode. All Growth SECURITY DEFINER functions explicitly place pg_temp last in their search paths. A regression creates shadow temporary billing/session/member tables and confirms the real session identity and provider-mode denial remain authoritative.

The optional Compose provider profile starts a payment worker with a distinct provisioned credential and private liveness heartbeat, without authentication credentials, demo factors or mailbox volumes. Real test networking requires GROWTH_PROVIDER_NETWORK=approved_test and fully validated test-only credentials. The default remains local fixture mode. The launcher and production-mode refusal remain unchanged.

## Evidence

54 focused checks passed, including mode mismatch and private heartbeat checks. Identity/billing/MFA coverage passes existing thresholds at 98.86% lines and 92.09% branches. The full legacy simulator/trading lifecycle passed after the entitlement change. The private provider drill passed HTTP authentication/authorization, keyed replay, invalid fields, cross-tenant reads, raw signature/account/origin rejection, event replay/conflict, asynchronous settlement, direct entitlement denial, authenticated-owner simulator denial, worker/database mismatch rejection, heartbeat creation and migration replay. Its Playwright journey passed preparation, ready status, signed webhook processing, paid refresh, duplicate delivery, tenant isolation and absence of outbound requests.

Hosted native, container/browser, source/image scans and legacy checks must pass on the final published revision. Vercel deployments remain disabled for main and rebuild/growth. Push and merge messages retain [skip render].

## Remaining release gates

Razorpay test credentials and reviewed public HTTPS ingress are still required for independent end-to-end provider validation. Local Host/origin restrictions remain deliberate and cannot directly receive a public provider callback. Do not expose this fixture server through an unreviewed tunnel or relax Host checks. Validate a dedicated staging ingress separately.

Only initial subscriptions and same-plan recurring settlements are prepared. Closed or uncertain subscriptions require operator review rather than another checkout. Cancellation/refund APIs, proration, dunning, chargebacks, tax, historical-period reconciliation, independent key custody, monitored staging, externally verified email and legal/business/commercial validation remain open in BLOCKERS.md. Keep production disabled.

References: [Razorpay subscription creation](https://razorpay.com/docs/api/payments/subscriptions/create-subscription) and [raw webhook validation](https://razorpay.com/docs/webhooks/validate-test).
