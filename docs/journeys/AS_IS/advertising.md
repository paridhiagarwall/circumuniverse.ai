# Advertising: current journey

A supplier asks for placement, approves a proposal and reads the result. This is a sandbox. Journeys: ADS-01, ADS-02. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/advertising.md).

```mermaid
flowchart TD
    request[Requested] --> proposal[Proposed]
    request -->|manager cannot decline, G-15| stop1[Stays open]
    proposal --> approved[Approved]
    proposal --> cancelled[Cancelled]
    approved --> active[Active]
    approved --> cancelled
    active -->|owner cannot stop, G-15| stop2[Runs on]
    active -->|last day passes, G-15| stop3[Placement ends, status stays]
    active --> done[Completed with spend]
```

## Dead ends

- The manager cannot decline and the owner cannot stop (G-15).

## Missing screens

- No report page with a date range, views or cost per lead.

## Duplicate actions

- A change to the budget needs a cancellation and a new request.

## Missing recovery

- No step sends a notice (G-09).
- The spend entry cannot be corrected.
- Deleting the listing leaves the campaign active (G-15).

## Works well

- Nothing starts without the owner's approval.
- Spend cannot pass the budget.
