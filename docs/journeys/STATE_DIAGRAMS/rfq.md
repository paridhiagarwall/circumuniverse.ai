# Request for quotation

Column: `requests.status`. It is free text with no check constraint and starts as `open` (`backend/growth/001.sql:27`). Only `accept` changes it (`backend/growth/app.js:636-661`).

```mermaid
stateDiagram-v2
    state "open" as open
    state "expired (computed)" as expired
    state "ordered" as ordered
    [*] --> open: rfq
    open --> expired: last day passes
    open --> ordered: accept
    expired --> [*]
    ordered --> [*]
```

## Rules

- `expired` is never stored. It is `open` with an end date in the past.
- A request lasts 1 to 90 days, 30 by default.
- A closed or expired request takes no quotation, revision or acceptance.
- There is no cancelled, edited or extended state (G-21).
