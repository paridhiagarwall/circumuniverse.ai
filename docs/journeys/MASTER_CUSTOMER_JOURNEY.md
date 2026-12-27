# Master customer journey

This page shows the whole life of a customer, from the first visit to the return after leaving. It describes commit `d2765fb`. Dotted lines are planned or missing. Emotions and pains in the matrix are research hypotheses. No customer was interviewed.

## Overview

```mermaid
flowchart LR
    visit[Acquisition] --> register[Registration]
    register --> review[Business review]
    review --> active{Business type}
    active -->|supplier| supply[Publish and answer]
    active -->|buyer| demand[Search and request]
    supply --> deal[Inquiry and quotation]
    demand --> deal
    deal --> order[Order]
    order -.->|no contact or delivery step| repeat[Repeat trade]
    repeat --> deal
    supply --> plan[Paid plan]
    supply --> ads[Campaign]
    ads --> deal
    plan --> late[Late payment]
    late --> plan
    late --> free[Free plan]
    free -.->|halted checkout blocks it| plan
    repeat -.-> quiet[Quiet customer]
    quiet -.->|planned journeys| repeat
    free --> leave[Exit]
    quiet --> leave
    leave -.->|planned| visit
```

## Stages

|Stage|Customer goal|First real result|Matrix ids|Current|Planned|
|---|---|---|---|---|---|
|Acquisition|See if this is worth the time|Opens the marketplace|ACQ-01 to ACQ-04|[AS_IS](AS_IS/acquisition.md)|[TO_BE](TO_BE/acquisition.md)|
|Authentication|Get in and stay safe|Confirmed email|AUTH-01 to AUTH-07|[AS_IS](AS_IS/authentication.md)|[TO_BE](TO_BE/authentication.md)|
|Onboarding|Get approved and start|Verified business|ONB-01, ONB-02|[AS_IS](AS_IS/onboarding.md)|[TO_BE](TO_BE/onboarding.md)|
|Supplier work|Win orders|Quotation accepted|SUP-01 to SUP-07|[AS_IS](AS_IS/supplier.md)|[TO_BE](TO_BE/supplier.md)|
|Buyer work|Buy at the right total|Order recorded|BUY-01 to BUY-06|[AS_IS](AS_IS/buyer.md)|[TO_BE](TO_BE/buyer.md)|
|Billing|Pay for more listings|Settlement checked|BIL-01 to BIL-07|[AS_IS](AS_IS/billing.md)|[TO_BE](TO_BE/billing.md)|
|Advertising|Get more good inquiries|Campaign completed|ADS-01, ADS-02|[AS_IS](AS_IS/advertising.md)|[TO_BE](TO_BE/advertising.md)|
|Engagement|Never miss a message|Notification opened|ENG-01 to ENG-04|[AS_IS](AS_IS/engagement.md)|[TO_BE](TO_BE/engagement.md)|
|Administration|Keep the marketplace honest|Decision recorded|ADM-01 to ADM-09|[AS_IS](AS_IS/administration.md)|[TO_BE](TO_BE/administration.md)|
|Exit and return|Leave without loss, or come back|Data downloaded, or plan bought again|EXT-01 to EXT-03|[AS_IS](AS_IS/exit.md)|[TO_BE](TO_BE/exit.md)|

## Where the journey breaks today

1. A buyer can be stopped from accepting by a record of another supplier (G-01).
2. Suppliers do not hear about new requests, so buyers may wait for nothing (G-10).
3. After an order, the two parties have no contact in the product (G-03).
4. A customer who stops paying cannot start again after a halt (G-06).
5. A suspended customer is not told why and cannot take its data (G-04).

The full list is in [GAPS](GAPS.md).

## Related files

- [Coverage matrix](JOURNEY_COVERAGE_MATRIX.csv): one row for each step. A step is named by `journey_id#step`, for example `BUY-02#5`. `next_step` uses the same form or `END`.
- [Screen matrix](../design/SCREEN_JOURNEY_MATRIX.csv)
- [Personas](../strategy/USER_PERSONAS.md)
- [Service blueprints](SERVICE_BLUEPRINTS/README.md)
- [Sequence diagrams](SEQUENCE_DIAGRAMS/README.md)
- [State diagrams](STATE_DIAGRAMS/README.md)

## Status words in the matrix

- **verified**: an automated test covers the step, and it passed in a private local run during this review.
- **implemented_untested**: the code exists, but no test covers this step.
- **planned**: another engineer builds it, or it is next. For a CRM step, the command exists and is tested, but the page does not exist.
- **gap**: the step is broken, missing or misleading.
