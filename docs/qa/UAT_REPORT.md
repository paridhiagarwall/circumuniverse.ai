# Manual UAT checklist

Pending execution. Use [test actors](TEST_PLAN.md) and separate sessions. Check outcomes after refresh in both participating accounts. Record UI gaps even when the API can perform the action. Bracketed IDs map to the brief in order.

## J1 · Supplier to qualified inquiry

- [ ] Register a new Pune supplier A. Check pending status and inability to publish a storefront. Have admin verify A. Publish a bio and a uniquely named Physical listing at INR 500, minimum 1.
- [ ] Find the published item as a signed-out visitor and as new buyer B registered for J2. Filter by category and store. Check supplier, bio, price and minimum. B submits a delivery inquiry.
- [ ] A sees the note and buyer contact and qualifies the lead. B sees the updated status. Repeat inquiry must leave one lead for that buyer and listing.

## J2 · RFQ to order

- [ ] B requests five units. A and seeded owner submit three-day quotes for INR 2,000 and 2,100 with distinct delivery terms. B compares totals, terms and expiry in ascending total order. Neither supplier sees the competing quote.
- [ ] B accepts A's quote. Refresh and retry. Expect one order for INR 2,000 linked to the RFQ and winning quote, visible to B and A only. The total is for the whole offer. Check the losing supplier cannot submit another quote on the closed request.
- [ ] On a separate open RFQ attempt acceptance after expiry. Expect no order. The order record alone does not demonstrate an issued purchase-order document.

## J3 · Software demo inquiry

- [ ] Register a separate software supplier, verify and publish a storefront and SaaS listing. B finds it using the SaaS filter and requests a demo in the inquiry note. Verify the supplier sees the exact note, buyer and category and can qualify it.
- [ ] Distinguish generic lead capture from dedicated demo handling. Record any missing demo action, scheduling or CRM handoff separately. The seed listing Linewatch Cloud can check discovery alone.

## J4 · Membership

- [ ] A publishes a second visible listing. Third is blocked on Free. Simulate failed Pro payment. Confirm unchanged access and failed history. Then choose paid Pro and retry publication successfully.
- [ ] Upgrade to Scale and cancel to Free. Confirm payment amounts and revision changes against [billing rules](API_TEST_REPORT.md). Existing three visible listings should remain discoverable under current code. Additional publication stays blocked. Flag retention for product review.
- [ ] Check a separate expired paid fixture returns effective Free access. No external charge or refund should occur.

## J5 · Campaign and report

- [ ] A requests a three-day campaign on the first listing with INR 1,000 budget, objective and audience. Ads reviews and proposes terms. A approves. Ads activates. Confirm sponsored placement during the active window.
- [ ] Use procurement for a fresh inquiry. A qualifies it. Ads completes with INR 500 spend. Confirm one attributed lead, one qualified and 500 spent for this campaign. Verify sponsorship ends. Inspect report visibility in owner and ads sessions.
- [ ] Cancel a separate proposed campaign as A. Activation must fail. Check cancellation after activation is blocked. Distinguish stored counts from external delivery or an exported report.

## J6 · Administration

- [ ] Admin checks A's verification, effective plan and payment history. Hide the first listing. Confirm absence from public search and storefront and rejection of a fresh inquiry. A should retain the hidden row in its own inventory.
- [ ] Correlate business_verified and listing_hidden with the admin actor and correct target IDs. Check subscription history against J4. Oversight does not imply admin plan editing.

## J7 · Organization isolation

- [ ] Create a fresh unqualified lead for A. In the independent vendor session verify its absence. Use the controlled API check in [security review](SECURITY_TEST_REPORT.md) to attempt qualification. Confirm denial, unchanged status for A and a matching admin event.
- [ ] Repeat with procurement attempting to accept B's fresh quote. Confirm no order and no disclosure of B's private quotes or orders. Sign out and check browser back, refresh and account switching for stale private data.
