# Authentication: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/authentication.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    signin[Sign in] --> factor{Factor needed?}
    factor -->|has it| home[Requested page]
    factor -->|must enroll| enroll[Enroll before other actions]
    enroll --> home
    factor -->|lost it| ask[Ask for a reset]
    ask --> approve[Second staff member approves]
    approve --> enroll
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Every staff role needs a factor and can enroll during the invitation|`staff_invite`, `mfa_start`|G-05, G-08|Sign-in without a factor leads only to enrollment|
|Factor reset with a second person|`approval_request`, `approval_decide`|G-08|The requester cannot approve. All sessions end|
|Same answer for every address on Recover|`recover`|G-17|Unknown, active and disabled addresses look the same|
|Emails name the page and hold a link|Mail worker|G-36|The token stays in the URL fragment and in no log|

## Open questions

- Who proves the identity of an owner who lost every factor?
