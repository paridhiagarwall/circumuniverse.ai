# Acquisition: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/acquisition.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    page[Any public page] --> act{Action needs an account?}
    act -->|no| read[Read or search]
    act -->|yes| choose[Join or sign in]
    choose --> keep[Remember page, business type and plan]
    keep --> done[Return to the same action]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Show "Join to send an inquiry" on each listing|None new|G-12|A signed-out visitor reaches the form in one click|
|Return to the requested page after sign-in|None new|G-12, G-35|A protected link opens its page after sign-in|
|Carry business type and plan into the form|`register`|G-26|The type from Solutions is selected and can be changed|

## Open questions

- Should a visitor send an inquiry before registration? This raises the risk of abuse.
