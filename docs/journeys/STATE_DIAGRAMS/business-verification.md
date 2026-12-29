# Business verification

Column: `organizations.status`. It is free text with no check constraint (`backend/growth/001.sql:6`). Commands: `backend/growth/app.js:353-390` and `backend/growth/app.js:494-506`.

```mermaid
stateDiagram-v2
    [*] --> pending: register
    pending --> verified: verify
    pending --> rejected: reject with reason
    rejected --> pending: resubmit
    verified --> suspended: suspend
    suspended --> verified: restore
```

## Rules

- `verify` and `reject` need the admin role and the current review version. `verify` also needs a confirmed contact.
- `resubmit` raises the review version by one. A decision on an old version returns 409.
- Contact confirmation is a separate flag on the review. It is not a status.
- `suspend` works only on a verified business. It stores no reason (G-04).
- There is no closed or deleted status (G-29).
- While the business is not verified, row security sees the role of a supplier member as `pending` (`backend/growth/007.sql:6`).
