# Subscription and failed payment

Goal: a supplier pays, keeps access through a short payment problem, and is never charged twice. State: current in provider test mode. Live payments are off. Trial, Starter, annual billing, seats, cancellation at period end and reactivation are planned.

|Step|Customer action|Screen|Front stage|Back stage|Service|Database|Integration|Notification|Automation|Money effect|Failure and recovery|
|---|---|---|---|---|---|---|---|---|---|---|---|
|1|Chooses Pro or Scale|Membership|"Preparing checkout"|Saves the wish|API `provider_checkout`|`provider_intents`|None|None|None|None|Open intent exists: 409 (G-06)|
|2|Refreshes|Membership|"Checkout ready"|Creates one subscription|Payment worker|`provider_intents`|Razorpay test|None|Worker pass|None|Timeout: "Needs review". Operator binds it, or nothing (G-07)|
|3|Pays|Provider page|Provider page|None|None|None|Razorpay test|From the provider|None|Customer is charged by the provider|Payment fails: try again on that page|
|4|Refreshes|Membership|Plan and paid-until date|Reads subscription, payment and invoice|Webhook, payment worker|`provider_events`, `provider_settlements`, `organizations`|Razorpay test|None|Event queue, five attempts|Paid access starts|Check fails: event failed, operator runs `retry_event`|
|5|Does not pay the next month|Membership|"Payment is late" with a date|Sets the grace date|Webhook, payment worker|`provider_intents`, `organizations`|Razorpay test|None (G-09)|Grace of 3 days from the unpaid date|No new income|Provider tries again. Payment restores access|
|6|Does nothing|Membership, Storefront|Free plan, extra listings hidden|Plan is computed on each read|`plan_now` in the database|`organizations`|Razorpay test|None|No timer is needed|Access ends, earned time stays|Wants to return: 409 while the intent is halted (G-06)|
|7|Asks to cancel or for a refund|Membership|"Requests and reviews alone do NOT stop renewals"|Admin reads and writes a note|API `provider_review_request`, `provider_review_decide`|`provider_reviews`|Razorpay dashboard, by hand|None (G-09)|None|None until someone acts at the provider|Request is forgotten: no reminder exists|
|8|Receives a refund|Membership|Refunded amount|Admin keeps or ends access|Webhook, API `refund_decide`|`provider_refunds`|Razorpay test|None|Hold until a decision|Money returns to the customer|Wrong decision: only a larger refund opens it again|

## Weak points

- Silence at step 5. The owner learns about a failed payment only on the Membership page.
- Step 6 loses a customer who wants to pay.
- Step 7 has two systems and one person who must keep them in agreement.
