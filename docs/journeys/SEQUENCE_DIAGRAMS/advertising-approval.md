# Advertising approval

Sandbox only. No channel is connected and no money is spent.

```mermaid
sequenceDiagram
    actor O as Supplier owner
    participant A as API
    participant D as Database
    actor G as Advertising manager
    actor B as Buyer
    O->>A: campaign with listing, goal, audience, budget and days
    A->>D: Status requested
    Note over O,G: No step sends a notification (G-09)
    G->>A: advance to proposed with a proposal
    A->>D: Status proposed
    alt Owner agrees
        O->>A: advance to approved
        G->>A: advance to active
        A->>D: Check that the listing is published, set the start
        B->>A: GET /v1/state
        A-->>B: Listing first, marked Sponsored
        B->>A: lead with the campaign id
        A->>D: Lead linked to the campaign
        G->>A: advance to completed with spend
        A->>D: Status completed, ledger row
    else Owner does not agree
        O->>A: advance to cancelled
        A->>D: Status cancelled
    end
```

Code: `backend/growth/app.js:692-757`. Test: `backend/growth/flow.js:149-240`.
