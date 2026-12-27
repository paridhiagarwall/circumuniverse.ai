# Billing: current journey

A supplier chooses a plan, pays, renews, and asks for a refund or cancellation. Live payments are off. Journeys: BIL-01 to BIL-07. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/billing.md).

```mermaid
flowchart TD
    plan[Choose a plan] --> mode{Payment mode}
    mode -->|simulator| paid[Plan active for one month]
    mode -->|provider test| intent[Checkout queued]
    intent --> ready[Checkout ready]
    intent -->|timeout| uncertain[Needs review]
    uncertain -->|no release, G-07| stop1[Dead end]
    ready --> settled[Payment checked, plan active]
    ready -->|never paid, G-06| stop2[Blocks a new checkout]
    settled --> late[Payment late, grace of 3 days]
    late --> settled
    late --> halted[Halted, plan is Free]
    halted -->|G-06| stop2
    settled --> review[Cancellation or refund review]
    review -->|changes nothing, G-14| settled
```

## Dead ends

- A halted or unpaid checkout blocks every new checkout (G-06).
- An uncertain checkout can stay blocked for good (G-07).
- A cancellation request does not cancel (G-14).

## Missing screens

- No invoice or receipt to download.
- No support page behind "Contact support" (G-07).
- No page for failed payment events. Operators use the command line.

## Duplicate actions

- The admin records a refund review, refunds at the provider, and decides access in a third place (G-19).

## Missing recovery

- No notice of a late payment, a lapse or a decision (G-09).
- The simulator removes paid time on cancel and on refund (G-30).
- The provider is never asked for the current status without an event (G-31).

## Works well

- A timeout never creates a second subscription.
- Events of another product change nothing.
- Access starts only after the payment and the invoice are checked.
