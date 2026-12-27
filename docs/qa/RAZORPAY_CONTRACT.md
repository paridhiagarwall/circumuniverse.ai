# Razorpay test adapter contract

The payment feature is intentionally offline and off by default. There is no API route, public webhook endpoint or UI checkout integration. The standalone adapter is separate from the provider migration, queue and injectable worker; their presence does not activate payments. Credential availability alone does not wire or authorize them. No external provider API calls, credential-file reads, database operations, deployment or git operations were used for the adapter validation or this contract review. Official public documentation was consulted read-only. Adapter verification uses synthetic fixtures and injected fetchers only; worker review used an in-memory database substitute. These statements do not claim database integration evidence from other contributors.

## Interface

`razorpayConfig(env = process.env)` throws unless `GROWTH_PAYMENT_MODE=razorpay_test` and all of `RZP_TEST_KEY_ID` (`rzp_test_` prefix), `RZP_TEST_KEY_SECRET`, `RZP_WEBHOOK_SECRET`, `RZP_ACCOUNT_ID`, `RZP_PRO_PLAN_ID`, `RZP_SCALE_PLAN_ID` validate. Plan IDs must differ. Live key IDs and live-key markers in secrets are rejected. Returns `{keyId,keySecret,webhookSecret,accountId,plans:{Pro,Scale}}` for trusted internal use; never serialize or log this object.

`createTestSubscription({intent,plan}, options = {})` accepts an opaque, non-PII intent token (1–128 ASCII letters/digits/underscore/hyphen) and `Pro` or `Scale`. Options support `{env,fetcher}`; omitted fetcher uses native fetch only when explicitly opted in through configuration. No request occurs at import. GET `/v1/plans/:id` must match the configured ID, `period=monthly`, `interval=1`, `item.currency=INR` and `item.amount=149900` (Pro) or `399900` (Scale). Only then POST `/v1/subscriptions` with `{plan_id,quantity:1,total_count:12,customer_notify:0,notes:{intent}}`. Success requires matching plan, intent, quantity, cycle count, created status, subscription ID and HTTPS `rzp.io` short URL without credentials, alternate port or fragment. Returns only `{providerId,url}`.

`fetchTestSubscription(id, options = {})` returns `{id,status,plan_id,current_start,current_end,notes:{intent}}`. Period bounds may be null; otherwise nonnegative safe integers. A subscription created by this adapter must retain its opaque intent.

`fetchTestPayment(id, options = {})` returns `{id,status,captured,amount,currency,invoice_id,created_at}`. Invoice ID may be null; captured must be boolean, amount/time nonnegative safe integers, currency INR.

`fetchTestInvoice(id, options = {})` returns `{id,subscription_id,payment_id,status,amount_paid,currency}`. Payment ID may be null; subscription ID is required for subscription reconciliation. Amount is a nonnegative safe integer in paise, currency INR. Fetches validate resource IDs, response identity and status enums, and discard all other provider fields.

All requests use the fixed `https://api.razorpay.com/v1/` origin with Basic authentication, `redirect:error`, a five-second deadline covering headers and body, and a streamed JSON limit of 65,536 bytes. No automatic retries occur. Errors have a fixed sanitized message plus `{code,status,uncertain}`; provider descriptions, response bodies, credentials and transport causes are never included. `status` is null where unavailable. POST transport errors, timeouts, server errors, HTTP 408, redirects or malformed/ambiguous success responses set `uncertain=true`. Preflight failures and ordinary definitive 4xx responses do not. Persist uncertainty and reconcile independently before another creation; absence of a returned ID is not proof of absence at the provider.

## Webhook boundary

`verifyWebhook(raw, headers, env = process.env)` accepts a raw Buffer up to 204,800 bytes and Node header records or Headers. It verifies raw-byte HMAC-SHA256 with timing-safe digest comparison before JSON parsing, checks the configured account, event identity, subscription/plan/payment/invoice ID formats and numeric types. Accepted events are `subscription.charged`, `pending`, `halted`, `cancelled`, `completed`, `activated`, `authenticated` (each with the `subscription.` prefix). Charged requires a captured payment. Other events may omit payment. Signed payment fields, when present, must include an integer amount/time, boolean captured and INR currency. Optional subscription numeric fields reject string coercion and non-integers.

Returns only `{id,bodyHash,event,subscriptionId,paymentId,createdAt}`. `id` comes from `x-razorpay-event-id`; `bodyHash` is raw-body SHA256; `paymentId` is null if absent. Raw payloads, notes, customer information and secrets are neither returned nor persisted. Header event identity is not included in the body HMAC: downstream processing must use durable event deduplication plus body-hash conflict handling and authoritative provider reconciliation.

The standalone provider migration and worker must be validated separately before any API/UI activation. The webhook enqueue helper accepts already verified metadata and does not verify signatures itself: a future ingress must enforce the raw-body verifier before calling it, using the separately trusted payments role. Never infer tenant ownership from webhook notes or grant entitlement solely from webhook arrival or a checkout redirect. Fetch payment, invoice and subscription and compare their IDs, the subscription intent note against the server-owned intent ID, plan, exact amount, INR currency, captured payment, paid invoice and billing period before settlement. The database intent mapping supplies tenant ownership. A current organization subscription/revision guard must prevent a superseded subscription from changing the current plan. Runtime SQL privileges, replay handling, transactional settlement, crash recovery and retryable authoritative GET failures need independent denial/concurrency evidence. Never automatically retry a subscription creation after an ambiguous POST outcome.

## Offline evidence

Run `node --test backend/growth/provider-check.js`. Eight tests passed: configuration/disabled/live-key denials; both exact plan/POST contracts; preflight/input denials; HTTP 400/401/429/500, transport, invalid JSON, oversize and ambiguous creation with no retries; minimal fetch projections and malformed field rejection; all seven webhook events; tampering/account/event/ID/numeric denials; five-second POST timeout uncertainty. Tests use no real provider connections. Real test-account interoperability and database binding remain unverified.

## Official references

- [Fetch plan](https://razorpay.com/docs/api/payments/subscriptions/fetch-a-plan): period, interval, item amount/currency and fixed GET path.
- [Create subscription](https://razorpay.com/docs/api/payments/subscriptions/create-subscription): plan, quantity, total_count, customer_notify, notes and short_url fields.
- [Fetch subscription](https://razorpay.com/docs/api/payments/subscriptions/fetch-subscription-id): status and nullable current_start/current_end.
- [Fetch payment](https://razorpay.com/docs/api/payments/fetch-with-id): status, captured, amount, currency, invoice_id and created_at.
- [Fetch invoice](https://razorpay.com/docs/api/payments/invoices/fetch-with-id): payment linkage, status, amount_paid and currency.
- [Subscription webhook samples](https://razorpay.com/docs/webhooks/subscriptions): account_id, event, created_at, subscription entities and optional payment entities.
- [Webhook validation](https://razorpay.com/docs/webhooks/validate-test): raw-body signature validation and event-ID deduplication.
