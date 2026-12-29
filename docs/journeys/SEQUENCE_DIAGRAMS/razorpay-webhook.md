# Razorpay webhook

The merchant account also serves another product. Its events must not change anything here.

```mermaid
sequenceDiagram
    participant R as Razorpay
    participant A as POST /webhooks/razorpay
    participant D as Database
    participant P as Payment worker
    R->>A: Raw body, signature, event id
    alt Payment mode is off
        A-->>R: 503
    else Signature, account or shape is wrong
        A-->>R: 400
    else Event type is not one of ours
        A-->>R: 200, nothing stored
    else Subscription or payment is unknown and carries no intent of ours
        A-->>R: 200, nothing stored
    else Our intent exists but is not bound yet
        A-->>R: 404, provider sends it again later
    else Same event id with another body
        A-->>R: 409
    else Known subscription
        A->>D: Store the event once, state queued
        A-->>R: 200
        P->>D: Claim the event later
    end
```

Event types that we read: `subscription.charged`, `pending`, `halted`, `cancelled`, `completed`, `activated`, `authenticated`, and `refund.created`, `refund.processed` (`backend/growth/razorpay-webhook.js:5-6`). `paused`, `resumed` and expiry are not read (G-31).

Tests: `backend/growth/provider-http.js:52`, `backend/growth/provider-scenario.js:60-65`. A real Razorpay event was not tested.
