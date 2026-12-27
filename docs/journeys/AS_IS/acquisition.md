# Acquisition: current journey

A visitor reads the website, looks at the marketplace and registers. Journeys: ACQ-01 to ACQ-04. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/acquisition.md).

```mermaid
flowchart TD
    home[Home page] --> demo[Sample comparison]
    home --> discover[Discover, signed out]
    pricing[Pricing] --> register[Register]
    solutions[Solutions] --> register
    ads[Advertising] --> request[Request a campaign]
    request -->|no message, G-12| discover
    demo --> register
    discover --> store[Supplier page]
    store -->|no inquiry button, G-12| stop1[Dead end]
    register -->|buyer is preselected, G-26| pending[Pending business]
```

## Dead ends

- A signed-out visitor finds a listing and cannot act on it (G-12).
- "Request a campaign" and "Open workspace" can land on Discover without a message (G-12).
- The page of a supplier without a visible listing has no name (G-40).

## Missing screens

- No prompt to join on a listing.
- No contact page or support address (`growth/site/Pages.jsx:272`).

## Duplicate actions

- The visitor states the business type on Solutions and again in the form.
- The visitor picks a plan on Pricing and again in Membership (G-26).

## Missing recovery

- The page asked for is lost after sign-in (G-12).

## Works well

- The website counts actions without identifying a visitor.
- Prices on the website come from the same plan table as the server.
