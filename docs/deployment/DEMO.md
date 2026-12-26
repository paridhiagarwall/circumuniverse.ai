# Local product tour

Use synthetic information only. No real mail, money or advertising leaves the app. All seeded accounts use the random password in the private file printed by the launcher. Use separate browser profiles or sign out between steps. Roles are fixed for this pilot.

1. Browse by city or search for cartons. Register a supplier, then sign in as admin@example.test and verify the new organization under Review. This is a manual demo decision without document verification.
2. Return as the supplier. Publish a description in Storefront, then a physical item or a SaaS offer. Register a buyer and have the admin verify it too, or use buyer@example.test. In Discover, open Send inquiry or Request demo and send one message. In Leads, qualify it as supplier.
3. As buyer post an RFQ for 500 cartons delivered to Pune. Use packaging@example.test and owner@example.test to submit separate delivered totals. The buyer can compare terms, expiry dates and totals in Requests. Accept one quote and inspect Orders. Orders record commitments only.
4. Sales staff use sales@example.test for Forma Works. They can manage leads and quote, without plan management. procurement@example.test is a second buyer with buyer permissions. vendor@example.test manages Relay Systems.
5. As owner@example.test use Membership to simulate Pro, Scale or immediate cancellation. The billing event and effective limit update locally. No renewal worker or payment provider runs.
6. As owner request a campaign on an existing listing. ads@example.test proposes the placement. Owner approves its budget. Ads activates it. A different buyer inquires on the sponsored item. Supplier qualifies. Ads enters a manual spend amount within budget and completes. Inspect the lead count. This is placement attribution and cannot establish incremental revenue.
7. As admin inspect Review, hide a listing via Discover and inspect Audit. Reopen a tab to refresh when another person acts. There is no live push.

To run the automated tour use a fresh disposable instance. Set PGHOST to the printed private directory, PGDATABASE=growth, NODE_ENV=development, and export DEMO_PASSWORD from its pass file. Run node --test backend/growth/flow.js, node growth/journey.mjs and node backend/growth/benchmark.js separately. The browser suite needs matching Playwright Chromium. Tests create records. Never run on a shared demo. Playwright traces may contain session data. Keep them local.
