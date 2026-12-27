# Quotation

A quotation has no status column. The state comes from its end date, its revision number and the request.

```mermaid
stateDiagram-v2
    state "Valid" as valid
    state "Expired (computed)" as expired
    state "Accepted (an order exists)" as accepted
    state "Not chosen (computed)" as other
    [*] --> valid: quote
    valid --> valid: revise_quote
    valid --> expired: end date passes
    expired --> valid: revise_quote while the request is open
    valid --> accepted: accept the current revision
    valid --> other: buyer accepts another quotation
    expired --> other: buyer accepts another quotation
    accepted --> [*]
    other --> [*]
```

## Rules

- One quotation per supplier and request (`backend/growth/001.sql:30`).
- A revision raises the number and keeps the old version in `quote_revisions`.
- Accepting an old revision returns 409. Accepting an expired quotation returns 403 (G-38).
- A supplier cannot withdraw and a buyer cannot decline (G-21).
- Losing bidders get no notice (G-10).
