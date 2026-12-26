# Defensive security baseline

Static sample at `8144f48`. No live requests, database access, credential inspection, dependency service queries or penetration testing. Confidence below describes source evidence. Actual exposure remains unknown.

## Controls to retain

- `backend/app.js` registers Helmet, CORS, a 100 KB JSON cap and a separate 200 KB raw payment webhook. Preserve body ordering and verify signature and duplicate-event handling with synthetic events.
- `backend/middleware/authMiddleware.js` checks JWT, user, token version and revocation for session-bearing tokens. Legacy tokens without a session ID have an explicit compatibility path. Confirm expiry of that population before retiring it.
- `backend/middleware/tenantContext.js` resolves memberships, tenant status and tenant-specific custom roles. Keep server-derived context and `utils/tenantScope.js` together. Prior [security review](../SECURITY_REVIEW.md) evidence needs current regression results.
- `backend/config/validateEnv.js` requires JWT configuration and production database, storage and payment settings. SMTP omissions warn only. Check OTP delivery failure and log redaction with dummy data. Tracked environment files found were backend examples. This does not establish clean history.

## Review priorities

| Priority and confidence | Source observation | Defensive acceptance check |
|---|---|---|
| High, high confidence in code difference | `publicTenant` verifies a JWT and resolves membership without the protected middleware's session and token-version checks. Product reads use this path (`routes/productRoutes.js`). Whether responses contain member-only data needs confirmation. | Share optional identity validation. With synthetic revoked and version-stale sessions, compare catalogue output with guest output. No member context or negotiated price should survive. Valid members retain their own context. |
| High, deployment dependent | `controllers/attachmentController.js` checks cart/order ownership or order.read_all before signing. `config/supabaseStorage.js` supports public and private buckets. Signing alone cannot restrict an already public object. `app.js` also mounts local requirements files statically. | Separate public product media from private documents. Review bucket policies offline, disable production disk serving and test owner, authorized staff, other tenant, guest and expired links with fake storage. Confirm private originals require authorization. |
| Medium, high confidence in fallback | `resolveMembership` can select the first membership when a requested workspace is unavailable. This still requires membership but can change the intended workspace. | Define explicit stale-selection behavior. In a two-workspace fixture, remove one membership and require reselection before a write. Assert no mutation in either workspace. |
| Medium, environment unknown | `vercel.json` pins a hosted API destination. A preview using that rewrite may send test traffic to the hosted backend. | Verify preview routing from configuration. Require isolated API and database targets and stub email, payment and push providers before browser tests. |

## Evidence still needed

Review both lockfiles against an approved advisory snapshot, including development tooling separately from CI's production audit. Confirm proxy trust and CORS match the intended ingress, storage policy is private for documents, backup restoration works and logs exclude tokens, OTPs and signed links. Record sanitized evidence and residual risk. No vulnerability count or live security assurance is implied.
