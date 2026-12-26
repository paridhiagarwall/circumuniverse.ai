See [executed results](RESULTS.md) for current outcomes. This checklist records the earlier review.

# API review · planned checks

[flow.js](../../backend/growth/flow.js) is one sequential Node test against a running loopback service. An early failure prevents later assertions. See [journey mapping](E2E_TEST_REPORT.md) for the assertions present. The checks below describe expected behavior from [server.js](../../backend/growth/server.js), [state.js](../../backend/growth/state.js) and SQL constraints. No run results are reported here.

Use GET /v1/state and POST /v1/{action} with JSON, X-Workspace set to growth and the actor's own cu cookie. Expect 200 on success. Compare state before and after every rejection, including payment revision, counts and events. Only an intended denial audit should survive a rejected transaction.

| ID | Exercise | Expected |
|---|---|---|
| A1 | Register same business with changed case, then fresh business with duplicate email | 409 each. No orphan organization. Retry fresh name with unused email |
| A2 | Before quota is full, try negative price, zero minimum, fractional price, USD and blank details separately | 400 each. Duplicate title within org gives 409 |
| A3 | Search q, category and store over 13 matching items with stable data | Page 0 has 12 and more true. Page 1 has one and more false. Sponsored first then descending ID |
| A4 | Repeat lead for same buyer and listing, then qualify twice | Duplicate 409, repeat qualification 403. One qualified lead |
| A5 | RFQ qty 0, negative or fractional. Quote total 0 or days 91. Repeat valid supplier quote | Invalid inputs 400, duplicate 409. Expired acceptance 403 |
| A6 | Concurrently accept two distinct valid quotes as same buyer | One 200 and one 409. One ordered request, one matching order and one order_created event |
| A7 | Two simultaneous listings with one slot left, then two paid changes using same valid revision | Each pair has one 200 and one 409. Reconcile visible count and payment history |
| A8 | Campaign budget 0, days 0 or 91, completion spend above budget | 400. Active status survives invalid completion. Spend 0 and exact budget valid on separate campaigns |
| A9 | Skip proposal or activate cancelled campaign as ads | 409 with no campaign change |

## Billing oracle

Plan tuples in [db.js](../../backend/growth/db.js) are INR amount and visible listing cap. Free (0, 2), Pro (1499, 20), Scale (3999, 100). Exercise cap and cap + 1 for each. Only visible rows count.

Starting Free at revision 0, submit failed Pro, paid Pro, paid Scale and cancelled Free with revisions 0 through 3. Expect amounts 1499, 1499, 3999 and 0. Each recorded attempt increments revision once. Failed amount is an attempt, excluded from the paid sum of INR 5,498. Paid changes set a new one-month term from transaction time. Cancellation clears the end date. Reject stale revision or same effective plan with 409 and invalid plan/outcome pairs with 400. No provider settlement, taxes, credits or proration are calculated here.
