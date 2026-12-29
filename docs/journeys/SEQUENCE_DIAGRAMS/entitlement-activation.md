# Entitlement activation

A webhook never gives access. The worker reads the provider first.

```mermaid
sequenceDiagram
    participant P as Payment worker
    participant D as Database
    participant R as Payment provider
    participant A as API
    actor O as Owner
    P->>D: Claim a queued event and lock its intent
    P->>R: Read the subscription
    P->>R: Read the payment
    P->>R: Read the invoice
    P->>P: Compare ids, plan, amount, currency and period
    alt All checks pass
        P->>D: Insert the settlement once
        P->>D: Set plan and paid date, clear grace
        P->>D: Event processed
    else A check fails
        P->>D: Roll back to the savepoint, no access
        P->>D: Event failed
    else Provider cannot be reached
        P->>D: Event stays queued with a later time, five attempts
    end
    O->>A: GET /v1/state
    A->>D: plan_now with plan, paid date and grace date
    A-->>O: Active plan and paid-until date
    Note over D: No event row is written for a real subscription (G-46)
```

Code: `backend/growth/provider-worker.js:78-150`, `backend/growth/022.sql:38-48`. Tests: `backend/growth/provider-scenario.js:51-160`.
