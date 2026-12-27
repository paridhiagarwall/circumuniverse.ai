# Subscription purchase

Provider test mode only. Live payments are off.

```mermaid
sequenceDiagram
    actor O as Owner
    participant A as API
    participant D as Database
    participant P as Payment worker
    participant R as Payment provider
    O->>A: provider_checkout with plan and request key
    alt Plan is Free and no open intent exists
        A->>D: Insert the intent, state queued
        A-->>O: Checkout preparation pending
    else An open intent exists, also when halted or unpaid
        A-->>O: 409 (G-06)
    end
    P->>D: Claim the intent, state working
    P->>R: Create one subscription
    alt Valid answer
        R-->>P: Subscription id and link
        P->>D: State ready
    else Timeout or invalid answer
        P->>D: State uncertain, never create again
        Note over O,D: The owner is told to contact support, which does not exist (G-07)
    else Provider surely created nothing
        P->>D: State failed, a new checkout is allowed
    end
    O->>A: GET /v1/state with Refresh membership
    A-->>O: Checkout ready, link in razorpay_test mode only
    O->>R: Pay on the provider page
    R->>A: Signed event, see the webhook diagram
```

Code: `backend/growth/provider-api.js`, `backend/growth/provider-worker.js:27-76`. Tests: `backend/growth/provider-http.js`, `backend/growth/provider-scenario.js:217-239`.
