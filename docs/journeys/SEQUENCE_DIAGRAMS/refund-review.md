# Refund review

```mermaid
sequenceDiagram
    actor O as Owner
    participant A as API
    participant D as Database
    actor F as Admin
    participant R as Payment provider
    participant P as Payment worker
    O->>A: provider_review_request, kind refund, own payment
    A->>D: Insert the review, state pending
    F->>A: provider_review_decide with a note
    A->>D: State reviewed, no money and no access change
    Note over O,D: The owner is not told (G-09)
    F->>R: Refund by hand in the provider dashboard
    R->>A: refund.processed event
    A->>D: Store the event
    P->>R: Read the payment
    P->>D: Refund open, intent held for review
    F->>A: refund_decide
    alt Keep access
        A->>D: State kept, clear the hold
    else Stop access
        A->>D: State ended, only the period of this payment stops
    end
```

The review request and the refund are separate records. Nothing links them. Finance staff cannot do this work today, because the commands ask for the admin role (G-27).

Code: `backend/growth/provider-lifecycle.js`, `backend/growth/022.sql:69`, `backend/growth/provider-worker.js:11-16`. Tests: `backend/growth/lifecycle-http.js`, `backend/growth/provider-scenario.js:166`.
