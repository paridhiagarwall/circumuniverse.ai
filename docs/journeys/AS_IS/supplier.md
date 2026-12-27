# Supplier: current journey

A supplier publishes offers, answers inquiries, sends quotations and manages staff. Journeys: SUP-01 to SUP-07. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/supplier.md).

```mermaid
flowchart TD
    store[Storefront] --> list[Listing]
    list --> inquiry[Inquiry]
    inquiry --> reply[Reply and qualify]
    reply -->|Save stage fails, G-02| stop1[Dead end]
    reply -->|no quotation from an inquiry, G-11| stop2[Dead end]
    requests[Open requests, no alert, G-10] --> quote[Quotation]
    quote --> revise[Revision]
    revise -->|deal owner revoked, G-01| stop3[Error 500]
    quote --> won[Order]
    quote --> lost[Not chosen, no notice, G-10]
    won -->|no contact, G-03| stop4[Dead end]
```

## Dead ends

- "Save stage" on Leads always fails (G-02).
- A won order has no buyer contact (G-03).
- A revision fails when the deal owner was revoked (G-01).

## Missing screens

- Pipeline, Contacts and Tasks are empty pages (G-16).
- No page shows why a listing is hidden (G-13).

## Duplicate actions

- A buyer explains a need in an inquiry and again in a request (G-11).
- One buyer can become two contacts (G-23).
- One need can become two deals (G-11).

## Missing recovery

- No warning when two people edit one listing (G-44).
- A deal marked lost by mistake disagrees with its order (G-22).
- A contact cannot be deleted or merged (G-41).

## Works well

- Only the two parties can read an inquiry.
- Other bidders cannot see a quotation.
- A revoked person loses access at once.
