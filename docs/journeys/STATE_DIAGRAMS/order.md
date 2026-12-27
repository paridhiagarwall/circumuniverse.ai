# Order

An order has no status column (`backend/growth/001.sql:31-32`). It is created once and does not change.

```mermaid
stateDiagram-v2
    state "Recorded" as recorded
    state "Recorded and rated" as rated
    [*] --> recorded: accept
    recorded --> rated: rate, once
    rated --> [*]
```

## Rules

- One order per request. Two acceptances at the same time create one order.
- A buyer can rate at once. Nothing records confirmation, delivery, cancellation or a dispute (G-20).
- No notice goes out when a supplier is rated.
