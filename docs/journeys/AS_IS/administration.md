# Administration: current journey

Staff review businesses, moderate, suspend, decide on refunds and read the audit log. Journeys: ADM-01 to ADM-09. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/administration.md).

```mermaid
flowchart TD
    signin[Admin signs in with a factor] --> review[Review]
    signin --> audit[Audit, ids only, G-39]
    review --> decide[Verify or return]
    review --> suspend[Suspend without a reason, G-04]
    suspend --> restore[Restore]
    signin --> hide[Hide a listing]
    hide -->|no way back, G-13| stop1[Dead end]
    other[Finance, verifier, support and others] -->|commands ask for admin, G-27| stop2[Error 403]
    other -->|no factor needed, G-05| risk[Weak sign-in]
```

## Dead ends

- A hidden listing cannot be shown again (G-13).
- Nine staff roles can sign in but cannot do their work (G-27).

## Missing screens

- Overview, Accounts, Support desk, Approvals, Feature flags, Staff and System health are planned.
- No page for failed payment events.

## Duplicate actions

- Refund work happens in two places in the product and one at the provider (G-19).

## Missing recovery

- A suspension stores no reason and offers no appeal (G-04).
- Suspension hides old records from partners (G-18).

## Works well

- Two admins cannot both decide one application.
- Refused actions are recorded.
