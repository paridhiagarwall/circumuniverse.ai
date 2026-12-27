# Exit: current journey

A customer reduces the plan, takes data or leaves. Journeys: EXT-01 to EXT-03. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/exit.md).

```mermaid
flowchart TD
    leave[Wants to leave] --> data[Download data]
    data -->|parts are missing, G-28| partial[Incomplete file]
    leave --> stop[Stop paying]
    stop -->|review only, G-14| stop1[Renewal continues]
    leave --> close[Close the account]
    close -->|no page and no contact, G-29| stop2[Dead end]
    suspended[Suspended business] -->|download refused, G-04| stop3[Dead end]
```

## Dead ends

- No account closure and no contact for it (G-29).
- A suspended or rejected business cannot download its data (G-04).

## Missing screens

- No closure page, no exit question and no confirmation.

## Duplicate actions

- Contacts need a separate export.

## Missing recovery

- The renewal does not stop after a cancellation request (G-14).
- The supplier cannot choose which listings stay on the Free plan.

## Works well

- Buying a plan again shows the hidden listings again. Nothing is lost.
