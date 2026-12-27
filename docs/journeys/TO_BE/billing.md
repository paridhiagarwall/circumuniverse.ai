# Billing: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/billing.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    free[Free] --> trial[Trial with a clear end]
    free --> choose[Starter, Pro or Scale]
    trial --> choose
    choose --> pay[One checkout]
    pay -->|not paid| expire[Closes on a date]
    expire --> choose
    pay --> active[Active]
    active --> late[Late, owner is told]
    late --> active
    late --> ended[Free, owner is told]
    active --> cancel[Cancel at period end]
    cancel -->|undo| active
    cancel --> ended
    ended --> choose
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Trial, Starter, annual billing and seats|Subscription work. Command names are not fixed|None|Price and date are shown before the owner confirms|
|Cancel at period end, with undo|Subscription work|G-14, G-30|Access stays until the paid date|
|Reactivation and new checkout after a halt|Subscription work|G-06|A late payment on the old intent is held for review|
|Release an uncertain checkout|New operator action with approval|G-07|A new checkout works after the release|
|Notices for late payment, lapse and decisions|Trigger and mail worker|G-09|One notice for each event|
|Regular status check at the provider|Scheduled job|G-31|A paused subscription is seen without an event|

## Open questions

- Refund policy is not decided. A lawyer and an accountant must confirm it.
- What happens to extra seats after a downgrade?
