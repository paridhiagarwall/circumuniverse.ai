# Onboarding: current journey

A new business waits for a review and then starts to trade. Journeys: ONB-01, ONB-02. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/onboarding.md).

```mermaid
flowchart TD
    pending[Pending] --> confirm[Contact confirmed]
    confirm --> queue[Review queue, newest first, G-33]
    queue --> verify[Verified]
    queue --> reject[Returned with a reason]
    reject --> resubmit[New reference]
    resubmit --> queue
    verify -->|no notice, G-09| silent[Owner must look]
    silent --> empty[Workspace without a guide]
```

## Dead ends

- A sales member sees an empty Storefront until the owner writes a description (G-34).

## Missing screens

- No status banner for a pending supplier on Discover (`growth/main.jsx:474` covers buyers only).
- No first-steps guide. `onboarding` is planned.

## Duplicate actions

- The reference is one text field, so a returned applicant often sends the same facts again.

## Missing recovery

- No expected time, no contact and no notice of the decision (G-09).

## Works well

- A decision on an old version of the evidence is refused.
- The applicant can read the reason and try again.
