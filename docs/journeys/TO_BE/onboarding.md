# Onboarding: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/onboarding.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    pending[Pending with an expected time] --> review[Oldest first]
    review --> yes[Approved]
    review --> no[Returned with a reason]
    yes --> note[Notification and email]
    no --> note
    note --> guide[Checklist from real records]
    guide --> first[First listing or first request]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Checklist that closes from real records|`onboarding`, `guidance_preference`, `track_use`|None|Deleting the listing opens the task again|
|Notice of each decision|Trigger and mail worker|G-09|One notice for each decision|
|Queue with pending first and waiting time|`accounts_search`, `account_detail`|G-33|The oldest pending business is on top|

## Open questions

- What is the promised review time? No number is agreed.
- Which evidence is enough for each business type?
