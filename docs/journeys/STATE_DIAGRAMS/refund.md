# Refund

Column: `provider_refunds.state`, with a check constraint (`backend/growth/022.sql:8`). Decision: `decide_refund` (`backend/growth/022.sql:69`). Reopening: `recordRefund` (`backend/growth/provider-worker.js:11-16`).

```mermaid
stateDiagram-v2
    [*] --> open: provider reports a refund
    open --> kept: admin keeps access
    open --> ended: admin ends the period of this payment
    kept --> open: a larger refund arrives
    ended --> open: a larger refund arrives
```

## Refund and cancellation requests

A request from the owner is a different record: `provider_reviews.state` (`backend/growth/013.sql:20`).

```mermaid
stateDiagram-v2
    [*] --> pending: provider_review_request
    pending --> reviewed: provider_review_decide with a note
    reviewed --> [*]
```

- A review records a note. It moves no money and changes no access.
- The two records are not linked. An admin must match them by hand (G-19).
- A decision needs an admin and a note. The database refuses a half-filled decision (`backend/growth/022.sql:11`).
