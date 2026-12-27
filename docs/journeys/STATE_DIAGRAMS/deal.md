# Deal

Column: `deals.stage`. The check constraint allows `new`, `contacted`, `qualified`, `quoted`, `negotiation`, `won` and `lost` (`backend/growth/024.sql:14`). A second check says that `lost` has a reason and no other stage has one (`backend/growth/024.sql:19`). The trigger `guard_deal` limits moves out of `won` and `lost` (`backend/growth/024.sql:52-53`).

```mermaid
stateDiagram-v2
    [*] --> new: inquiry or manual deal
    [*] --> quoted: quotation sent
    new --> qualified: qualify
    contacted --> qualified: qualify
    new --> negotiation: revision
    contacted --> negotiation: revision
    qualified --> negotiation: revision
    quoted --> negotiation: revision
    new --> won: order
    contacted --> won: order
    qualified --> won: order
    quoted --> won: order
    negotiation --> won: order
    new --> lost: other bid accepted
    contacted --> lost: other bid accepted
    qualified --> lost: other bid accepted
    quoted --> lost: other bid accepted
    negotiation --> lost: other bid accepted
    lost --> contacted: reopened by hand
    won --> [*]
```

## Moves by hand

`crm_move` can move a deal from `new`, `contacted`, `qualified`, `quoted` or `negotiation` to any other stage, in both directions. That includes `won`, and `lost` with a reason. The diagram shows only the automatic moves and the reopening, so that it stays readable.

## Rules

- `won` never changes. This is also true for a manual mistake (G-22).
- `lost` can only change to `contacted`.
- An order does not change a deal that is already `lost` (G-22).
- An inquiry and a quotation make two different deals, because no command links them (G-11).
- Every update checks that the deal owner is active. This also stops automatic moves (G-01).
