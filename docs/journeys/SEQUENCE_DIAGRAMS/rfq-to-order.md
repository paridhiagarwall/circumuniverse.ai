# Request for quotation to order

```mermaid
sequenceDiagram
    actor B as Buyer
    participant A as API
    participant D as Database
    actor S as Supplier one
    actor T as Supplier two
    B->>A: rfq
    A->>D: Insert the request, status open
    Note over S,T: No notification (G-10)
    S->>A: quote
    A->>D: Insert the quotation, trigger creates a deal at quoted
    D-->>B: Notification quote
    T->>A: quote
    D-->>B: Notification quote
    S->>A: revise_quote
    A->>D: Keep the old version, revision plus one, deal to negotiation
    D-->>B: Notification quote
    B->>A: accept with the quotation id and revision
    A->>D: Lock the request
    alt Request open, quotation valid, revision current
        A->>D: Status ordered, insert the order
        D->>D: Trigger sets the winning deal to won and the others to lost
        D-->>S: Notification order
        A-->>B: Order
        Note over T: No notification (G-10)
    else Revision is old
        A-->>B: 409, reload and check the new price
    else A bidder's deal owner is disabled
        D-->>A: Trigger refuses, everything rolls back
        A-->>B: 500 (G-01)
    end
```

Code: `backend/growth/app.js:572-661`, `backend/growth/024.sql:86-106`. Test: `backend/growth/flow.js:241-281`.
