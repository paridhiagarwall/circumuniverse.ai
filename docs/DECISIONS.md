# Decisions log (CircumUniverse program)

The owner asked for autonomous delivery ("do it on your own, do not ask for every thing"). Open decisions from `IMPLEMENTATION_PLAN.md` section 3 were therefore resolved with the recommended option. Each is reversible unless noted; change one by editing this file and opening an issue.

| # | Decision | Chosen | Why | Reversibility |
|---|---|---|---|---|
| 1 | Storefront addressing | Path-based `/t/:slug` first | No domain or wildcard DNS needed | Subdomains can be added later without data change |
| 2 | Customer identity | One global `User` identity, one `customer` membership per tenant | Same buyer can use several tenants | Hard to change after data exists |
| 3 | Tenant payments | Each tenant uses its own Razorpay keys; the platform never holds tenant money | Avoids marketplace-style liability and payout regulation | Large change later |
| 4 | "Order Later" | Keep today's meaning (advance plus dispatch date); true saved/scheduled orders deferred | Preserves working behaviour; revisit after tenancy | Additive later |
| 5 | Storage | Tenant-prefixed keys now; bucket split (public photos, private attachments) when attachments become signed-only | Needs a production bucket action by the owner | Additive |
| 6 | SaaS billing | Trial and manual plans first (data model complete, no provider); provider integration last | Billing provider and prices are business decisions not yet made | Provider plugs into existing tables |
| 7 | Token storage | Stay on bearer tokens in `localStorage` for now; cookie sessions flagged in the security review | Changes CORS/CSRF/SPA together; do after tenancy is proven | Separate project |
| 8 | Hosting | Assume current Render and Supabase tiers; load measured in Phase 13 | Cannot verify plan from here | n/a |
| 9 | Rebranding | User-visible "SNE" becomes "CircumUniverse" in one late PR; legacy technical identifiers stay | Avoid mass rename risk | Easy |
| 10 | Platform admin bootstrap | Environment variable `PLATFORM_ADMIN_EMAILS` (comma-separated) grants the platform role to those verified accounts at login | No manual DB edit, no hardcoded person | Easy |

## Delivery rules for autonomous mode

1. All SaaS work lands on the long-lived integration branch `saas/circumuniverse` through small PRs, each green in CI. `main` (and therefore production on Render and Vercel) is not touched until the whole slice is migrated, rehearsed and tested, because new code reads columns that production does not have yet.
2. Production data and infrastructure are changed only by the owner: applying migrations, setting environment variables, rotating keys. The work produces the exact commands and a verified rehearsal; it does not run them against production.
3. Anything that would send money, email or messages to real people, or delete data, is not executed from automation.
4. Reports state only what was run: tests executed, passed and failed are quoted from real output.
