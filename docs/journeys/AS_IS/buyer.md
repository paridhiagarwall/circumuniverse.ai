# Buyer: current journey

A buyer finds suppliers, asks for prices, compares and orders. Journeys: BUY-01 to BUY-06. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/buyer.md).

```mermaid
flowchart TD
    search[Search] --> inquiry[Inquiry]
    inquiry --> talk[Messages]
    talk -->|new need, G-32| stop1[Error 409]
    talk -->|must start again, G-11| request
    search --> request[Request for quotation]
    request --> wait[Wait, suppliers are not told, G-10]
    wait --> none[No quotation]
    none -->|cannot edit, extend or repost, G-21| stop2[Dead end]
    wait --> compare[Compare]
    compare --> accept[Accept]
    accept -->|another bidder has a revoked owner, G-01| stop3[Error 500]
    accept --> order[Order]
    order -->|no contact, G-03| stop4[Dead end]
    order --> rate[Rate before delivery, G-20]
```

## Dead ends

- Acceptance can fail because of another company's record (G-01).
- The order has no supplier contact and no terms (G-03).
- A request cannot be changed or cancelled (G-21).

## Missing screens

- No order detail page, no delivery confirmation and no dispute page (G-20).
- No team page for buyers (G-25).
- Compare is planned.

## Duplicate actions

- The need is typed again to move from an inquiry to a request (G-11).
- An expired request must be typed again (G-21).

## Missing recovery

- When a supplier is suspended, its quotations vanish from view (G-18).
- An expired quotation gives "Access denied" (G-38).

## Works well

- Two acceptances at once create one order.
- An old revision cannot be accepted by mistake.
