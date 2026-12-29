# Razorpay isolation report

Growth will share a merchant account with Signal Prompt. **No Razorpay key was used, no request was sent to Razorpay, and nothing in the account or in Signal Prompt was read or changed.** All results come from invented objects on this computer.

|Risk|What the test does|Result|Proof|
|---|---|---|---|
|An event of the other product changes Growth|Sends signed events with an unknown subscription and an unknown payment|Accepted with success. No row changed|`provider-scenario.js`|
|Growth's webhook fails on foreign events and gets switched off|Sends event types that Growth does not use|Answered with success|`provider-check.js`|
|A foreign refund|Sends a refund for a payment that Growth never recorded|Ignored|`provider-scenario.js`|
|A forged event|Changes the bytes, the signature or the account|Refused|`provider-check.js`|
|A repeated event|Sends the same event again, and a new event for the same payment|Counted once|`provider-scenario.js`|
|A wrong amount, plan or invoice|Returns other values from the provider|No access granted, full rollback|`provider-scenario.js`|
|A payment on a checkout that the owner closed|Pays after "Start over"|No access. A person must decide|`provider-scenario.js`|
|A live key|Starts the server with a live key|Refused|`provider-check.js`, `provider-runner-check.js`|

## What this cannot show

- How Razorpay really orders, repeats or delays events.
- Whether Razorpay approves a second website for this account, and whether both products belong to one legal entity.
- API keys work for the whole account. Growth's code never lists or searches foreign objects, but a leaked key would reach both products.

Rules and preparation are in [the shared account page](../integrations/RAZORPAY_SHARED_ACCOUNT_STRATEGY.md).
