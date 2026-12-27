# One Razorpay account, two products

Signal Prompt already uses the Razorpay account. CircumUniverse can share it only under the conditions below. No key was used and nothing in the account was changed.

## What Razorpay allows

- One account can hold a main website and up to five more. Each one is reviewed by Razorpay. The page limits this to some business categories, so the owner must confirm it for this account.
- The terms do not allow a different legal entity to use the account. Both products must belong to the same one.
- An account can have up to 30 webhooks, each with its own secret.
- Collecting money for other sellers needs Razorpay Route and its own approval. Growth sells its own subscriptions only.

## How Growth stays separate

|Object|Rule|
|---|---|
|Plans|Growth uses its own plan identifiers. It checks price, currency and period with Razorpay before it creates a subscription|
|Subscriptions|Growth stores an intent first and puts its identifier in the notes. It never lists or searches other subscriptions|
|Webhook|Its own address and secret|
|Events of other products|Answered with success and ignored. Nothing is stored|
|Payments|The server fetches the payment, invoice and subscription, and compares all three with the stored intent|
|Refunds|Accepted only for a payment that Growth already recorded|
|Keys|Test keys only. The server rejects a live key|

API keys work for the whole account. Code checks keep Growth away from Signal Prompt data, but a leaked key would reach both. If that risk is not acceptable, use a separate merchant account.

## Before a test-mode run

The owner provides the test key pair, creates four test plans (monthly and yearly), adds a test webhook with a new secret, and confirms the legal entity. Before live payments, Razorpay must approve the CircumUniverse website, which needs published policies and contact details.

Sources: [website details](https://razorpay.com/docs/payments/dashboard/account-settings/business-website-details), [webhooks](https://razorpay.com/docs/webhooks/), [subscriptions](https://razorpay.com/docs/payments/subscriptions/states/), [Route](https://razorpay.com/docs/payments/route/), [terms](https://razorpay.com/terms/).
