# Growth API · local development

[OpenAPI 3.0.3](openapi.json) · [Postman v2.1](growth.postman_collection.json) · [Router](../../backend/growth/server.js) · [Reads](../../backend/growth/state.js) · [Scenario test](../../backend/growth/flow.js)

Use only an isolated growth development/test database with synthetic records. No legacy routes or credentials. Import the collection and select requests individually. Writes persist. Do not run the whole collection in order.

## Using the collection

Point `baseUrl` at your disposable instance (default port 4317). Enable the cookie jar. Check health and state. A missing or expired session returns public state with `me: null`. Keep password, otp, recoveryCode, resetToken and newPassword in private local variables only. Raw templates need JSON-safe values.

1. Set email to a synthetic seed account such as owner@example.test, buyer@example.test or sales@example.test. Use MFA login for admin@example.test and ads@example.test and any other account with an enabled factor. Supply otp or one single-use recoveryCode; a well-formed recoveryCode takes precedence over otp. Send otp as six digits in a string. The current or previous 30-second step must be newer than the last accepted step. Invalid or reused codes return 401. Check me after switching accounts.
2. Register with a unique sample address, organization name and synthetic evidence reference (1–160 characters). Registration starts no session. Use confirm with the email, the password and the newest private mailbox token. That opens the account and starts a session. Resend sends another token to an email address. Admins use organizations[].id and version as orgId and reviewVersion to verify or reject a pending submission. Rejection requires a reason (1–300 characters). The applicant sees review when present, including submitted, decided, reason and version. A rejected owner or buyer can resubmit evidence, clearing the decision and incrementing version. Refresh before reviewing again.
3. As verified supplier owner, set storeVersion from me.store_version (initially zero). Publishing a bio increments it. Stale store or review versions return 409. Create a listing and save its id as listingId. Request a campaign and save campaignId. Edit advance for each transition below. While active, submit a lead as verified buyer with the displayed campaign ID for attribution. Consent must be boolean true to share the submitting email with the supplier. Save leadId and switch to the supplier to qualify.
4. As verified buyer create an RFQ (days 1–90, default 30). Save requestId. Quote as verified supplier with validity of 1–90 days. Freight defaults to zero and is included in total, from zero through total. Save quoteId. The original buyer can accept once while both RFQ and quote are unexpired. Check the returned order id in orders. Expired open requests appear as expired where visible.
5. For recovery, use recover with a disposable account email. A valid address receives the same success response whether known or unknown. A known account gets a local mailbox JSON file only. GROWTH_MAILBOX must be an absolute, process-owned 0700 directory under the temporary root or /tmp in development or test. Unavailable configuration returns 503. Use the latest single-use token within 15 minutes with reset and a new password (at least 12 UTF-16 code units, at most 72 UTF-8 bytes). Reset revokes all member sessions. Sign in again.

## Sandbox billing

A verified supplier owner sends plan and current me.revision (zero allowed). Optional fields are currency (INR), simulateFailure and refund. Unknown fields, including outcome, return 400. The two flags default to false and cannot both be true. Neither may be true for Free.

- Pro or Scale starts or switches to one month from now. Buying the same active plan extends its end by one month. Free cancels an active plan. Expiry resolves to Free without an event.
- simulateFailure records a failed payment without changing entitlement. refund requires the active paid plan and a matching latest nonfailed paid charge. It records a negative amount and returns the organization to Free.
- Each recorded attempt, including failure, returns 200 with ok, payment id, outcome, incremented revision and replayed. Retry the same intent at its original revision to replay the result. A mismatched intent or future revision returns 409. Refresh state before a new operation.
- Owners can POST {} to reconcile. It checks signed receipts against payment rows and revision history. count includes failures and net sums nonfailed INR amounts including refunds. Inconsistency returns 500. The issuer is local to the process. No external processor or webhook participates.

## Runtime contract

All POSTs use JSON (send {} for logout) and X-Workspace set to growth. The latter is a fixed gate, never a tenant selector. The server resolves member and organization from cu. The cookie lacks Secure in this local runtime. Session lifetime is eight hours. The shared /v1 limiter allows 500 requests per IP per minute, with a second shared 40 per minute for login, register, recover, reset, join, resend, confirm, mfa_start, mfa_enable and mfa_disable (not mfa_status). Body limit is 12 KiB. Use INR integer values as supplied. The router rejects non-INR currency and generally ignores unrelated fields except on billing. Schemas describe supported input, including canonical trimmed values. Express may accept looser inputs. No runtime response schema enforcement.

State reads use a repeatable-read snapshot. Public results are visible listings from verified organizations, sponsored first then descending ID. q uses case-insensitive SQL pattern matching across title, details, category, organization name and city (first 100 characters, % and _ act as wildcards). category is exact and store accepts a 1–9 digit organization ID (zero or invalid input disables filtering). page is zero-based, clamped to 0–10000 with 12 results and a more flag. No client sort or other pagination.

Authenticated state adds all remaining arrays, empty when inaccessible. me.id is member ID. Verified suppliers get mine including hidden listings, open requests and requests they quoted. Buyers get own requests. Quotes (ascending total), orders and leads are scoped to participating organizations. Participating organizations see the submitting member’s email only with recorded consent. Both email and consent_at can be null. Campaigns are organization scoped except global ads/admin access. Owners see own payments, admins all payments, non-platform organizations and latest 100 global events by descending ID. Never export raw state to analytics.

Campaign transitions require campaign id and status. Ads moves requested → proposed with proposal, owner moves proposed → approved, ads moves approved → active → completed with integer spend from zero through budget on completion. Owning owner may cancel before activation using cancelled. Sponsorship times out independently of status. Completion records spend in the campaign ledger. No provider delivery or automatic completion.

Writes use transactions. Authentication routes lock the current member for authenticated calls; marketplace writes lock the current organization. Key transitions also lock or conditionally update resources. On rfq, lead, campaign, accept, quote, advance, store and list, optionally enable the Idempotency-Key header and set idempotencyKey to a fresh UUID v4 per operation. Within the same organization and member, retry with the same key, action and parsed JSON including property order to replay success. Changed input or action returns 409. Malformed nonempty keys return 400. Billing uses revision separately. Inspect state before retrying ambiguous writes, especially RFQs and campaigns. Uniqueness conflicts return 409, as do stale revisions and unavailable transitions. Some missing or ineligible targets return 403. Wrong action methods typically return 400. Unknown single actions with valid POST headers and session return 404. Unmatched Express routes may return non-JSON. Audit coverage is partial. See the [event map](../analytics/EVENT_TRACKING_PLAN.md).

Verified supplier owners invite sales staff by email. Use join with the same email, a fresh password and the local invitation token within 24 hours. The owner can revoke by invitations[].id. No external mail is sent.

## MFA enrollment and authentication boundary

Authentication actions (register, confirm, resend, login, recover, reset, join and all four MFA actions) use the separate restricted `growth_auth` role through `authPool`. Marketplace operations use `growth_runtime`; delivery has its own identity. Database roles and passwords are server configuration, never API request fields.

All MFA actions are authenticated **POST** requests with JSON and `X-Workspace: growth`. There is no `MFA_required` response property or error code: `mfa_status.required` expresses the role requirement. Admin and ads must have an enrolled factor to log in and cannot disable it. Other roles require a factor on login once enrolled. Missing, expired or reused required factors return 401.

| Action | Request | Success |
|---|---|---|
| `/v1/mfa_status` | `{}`; session only, no password proof | `enabled`, `pending`, `required` booleans |
| `/v1/mfa_start` | Current `password`; also active `otp` or `recoveryCode` when replacing an enabled factor | Sensitive Base32 `secret` and `uri`; pending enrollment lasts ten minutes |
| `/v1/mfa_enable` | Current `password` and `otp` from the pending enrollment | `recoveryCodes`: ten new single-use codes, returned only here |
| `/v1/mfa_disable` | Current `password` and active `otp` or `recoveryCode` | All three status booleans false; platform accounts receive 403 |

Start creates an independent random per-account secret, replaces pending enrollment and preserves any active factor until enable. Enable consumes the confirmation time step and replaces recovery codes. Both enable and disable revoke **all** member sessions and clear `cu`; sign in again. Wait for a fresh OTP window after enable or use a recovery code. Start and status do not revoke sessions. Password proof is the current password, with a maximum of 72 UTF-8 bytes; it is not a password change.

Login accepts `email`, `password` and either `otp` or `recoveryCode`. Recovery codes are 24 lowercase hexadecimal characters and single-use; login does not return them. Invalid factors return `Invalid or expired authentication factor` (401), invalid management password proof returns `Invalid password` (401), and disabling a platform factor returns `Platform accounts must retain MFA` (403). An absent or expired session returns 401. Enrollment secrets, URIs and recovery codes must never appear in shared examples, logs, collections or evidence.

The old shared-seed/derived-code instructions are deprecated. `GROWTH_MFA_SECRET` protects stored factor encryption; it is not a per-account authenticator seed. Bootstrap/demo factor provisioning is fixture-only: any independently generated factor file is private local fixture material, not an HTTP endpoint or a production enrollment/recovery mechanism. Use the API enrollment flow for account-managed factors. The collection contains placeholders only and does not automatically save enrollment responses or recovery codes.
