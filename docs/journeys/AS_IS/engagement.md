# Engagement: current journey

The product tells members about new events. Journeys: ENG-01 to ENG-04. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/engagement.md).

```mermaid
flowchart TD
    event[Partner acts] --> kind{Kind}
    kind -->|inquiry, quote, order, message| note[In-app notification]
    kind -->|all other events, G-09| silent[Nobody is told]
    note --> open[Open]
    open --> page[List page, not the record]
    page --> read[Mark all read for the organization]
```

## Dead ends

- A notification opens a list, not the record. With more than 25 records the item can be on another page.

## Missing screens

- Customers, Segments, Journeys and Analytics are planned.
- No preferences page.

## Duplicate actions

- Each colleague must find out who handles a notice. The read mark is shared.

## Missing recovery

- No message outside the product, so an inactive member hears nothing (G-09).

## Works well

- Each event creates one notice.
- Another organization cannot read or change it.
