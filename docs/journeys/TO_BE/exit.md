# Exit: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/exit.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    leave[Wants to leave] --> why[Optional reason]
    why --> cancel[Cancel at period end]
    why --> data[Full data download]
    why --> close[Close the account]
    close --> wait[Waiting time with undo]
    wait --> closed[Closed, confirmation sent]
    cancel --> free[Free plan]
    free --> back[Reactivate]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Full export in every status|`export`|G-04, G-28|A suspended owner downloads all own records|
|Closure with a waiting time|Not planned yet|G-29|Sign-in stops. Orders keep the records that the law requires|
|Choice of listings that stay|`catalog_archive`|None|The supplier picks the listings before the downgrade|

## Open questions

- How long must orders and payments be kept? A lawyer must confirm it.
