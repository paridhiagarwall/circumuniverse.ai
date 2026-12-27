# Administration: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/administration.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    staff[Staff role with a factor] --> overview[Overview]
    overview --> accounts[Accounts]
    overview --> support[Support desk]
    overview --> health[System health]
    accounts --> risky{Risky action?}
    risky -->|no| act[Act with a reason]
    risky -->|yes| approval[Second person decides]
    approval --> act
    act --> tell[Customer is told]
    act --> audit[Audit with names and command]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Staff access by permission|`staff_list`, `staff_invite`, `staff_change_role`, `staff_disable`|G-05, G-27|A verifier can verify and cannot suspend|
|Accounts and support|`accounts_search`, `account_detail`, `support_queue`, `ticket_answer`, `ticket_open`, `ticket_reply`|G-04, G-07|A suspended owner can write to support|
|Two-person approval|`approval_request`, `approval_decide`|G-08|The requester cannot decide|
|Flags and health|`flags_list`, `flag_save`, `overview`, `system_health`|None|A failed payment event is visible|
|Reversible moderation with a reason|`moderate` and a new command|G-13|The supplier reads the reason|

## Open questions

- Which actions need two people? The list is not agreed.
