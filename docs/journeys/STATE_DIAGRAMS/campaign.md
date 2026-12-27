# Campaign

Column: `campaigns.status`. It is free text with no check constraint and starts as `requested` (`backend/growth/001.sql:20`). Only `advance` changes it (`backend/growth/app.js:714-757`).

```mermaid
stateDiagram-v2
    [*] --> requested: owner sends campaign
    requested --> proposed: ads role
    proposed --> approved: owner
    approved --> active: ads role, listing must be published
    active --> completed: ads role enters spend
    requested --> cancelled: owner
    proposed --> cancelled: owner
    approved --> cancelled: owner
    completed --> [*]
    cancelled --> [*]
```

## Rules

- Spend cannot pass the budget. The database checks this (`backend/growth/001.sql:20`).
- Placement stops after the last day, but the status stays `active` (G-15).
- Nobody can cancel an `active` campaign, and the ads role cannot decline (G-15).
