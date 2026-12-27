# Razorpay webhook mapping

`POST /webhooks/razorpay` checks the signature over the raw body, stores the event once and answers. A worker processes it later. Razorpay counts an answer after five seconds, or any other status than 2xx, as a failure. It retries for 24 hours and then turns the webhook off.

|Event|Growth action|
|---|---|
|`subscription.charged`|Fetch subscription, payment and invoice. Compare plan, price, currency, period and intent. Record one settlement and extend access to the invoice period end|
|`subscription.pending`|Start the grace period, counted from the unpaid period end|
|`subscription.halted`|Show that payment needs attention. Access ends when the paid and grace time ends|
|`subscription.cancelled`, `subscription.completed`|Close the intent. Paid time stays|
|`subscription.activated`, `subscription.authenticated`|Update the shown status|
|Other subscription events, such as `paused`|Answer with success and store nothing. The next stored event reads the current status|
|`refund.created`, `refund.processed`|Record the refunded total for that payment and open a staff review|
|`refund.failed`|Not stored. No money left the account|
|Any event without a Growth subscription or payment|Answer with success and store nothing|
|A Growth subscription announced before its identifier is stored|Answer 404, so Razorpay sends it again|
|A repeated event or body|Answer with success. No second effect|
|A known event identifier with a different body|Answer 409|

A failed check is tried five times, with longer waits, and then waits for an operator. `provider-ops.js inspect` lists these events.

UPI and eMandate subscriptions cannot be changed. A plan change therefore needs a cancellation at the period end and a new subscription.
