# Product roadmap

Each step starts only when its gate is met. Dates are left out, because the gates depend on owner decisions and on customers.

|Step|Outcome|Gate to start|Done when|
|---|---|---|---|
|1. Local product|All modules in [the master PRD](MASTER_PRD.md) work together on one computer|None|Full regression, independent QA and security review have no open critical or high defect|
|2. Hosted preview|The same build works on real services with synthetic data|Owner approves the database target, the Vercel project and the first push|Smoke tests pass on the real address. Payments and advertising are off|
|3. Provider test mode|Checkout, renewal, failure and refund work with Razorpay test keys|Test keys and webhook secret from the owner|Every fixture test has a matching run in test mode|
|4. Closed pilot|Ten suppliers and ten buyers use it for a real need|Interviews, consent text, contact channel, approved privacy text|Pilot measures in [the pilot kit](../pilot/PILOT_KIT.md) are recorded, good or bad|
|5. Commercial launch|Suppliers pay|Paid hosting, backups, legal approval, live payment eligibility, explicit launch approval|Release gates in [BLOCKERS](../../BLOCKERS.md) are closed|
|6. Better matching|Buyers find a better shortlist faster|Enough real requests to compare methods|A new method beats the fixed rules in a blind comparison|

## Later, only with evidence

One company as buyer and supplier, one connected advertising account, email guidance, more cities, AI suggestions, procurement approval chains, settlements. Each needs a customer request or a measured problem first.
