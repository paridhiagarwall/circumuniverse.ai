# Registration and verification

```mermaid
sequenceDiagram
    actor O as Owner
    participant W as Workspace
    participant A as API
    participant D as Database
    participant M as Mail worker
    actor R as Admin
    O->>W: Fill in the form
    W->>A: register
    A->>D: Create organization, member, review, token, encrypted message, session
    D-->>A: Saved in one transaction
    A-->>W: Signed in, status pending
    M->>D: Claim the message
    M->>O: Email with a token
    O->>W: Enter the token within 30 minutes
    W->>A: confirm
    A->>D: Mark the contact as confirmed
    R->>A: GET /v1/state
    A-->>R: Businesses, newest first (G-33)
    alt Evidence is good
        R->>A: verify with the review version
        A->>D: Status verified, audit row
    else Evidence is not enough
        R->>A: reject with a reason
        A->>D: Status rejected, audit row
        O->>A: resubmit
        A->>D: Status pending, version plus one
    end
    Note over O,R: No message tells the owner about the decision (G-09)
```

Code: `backend/growth/app.js:286-390`, `backend/growth/identity.js`, `backend/growth/email.js`. Test: `backend/growth/flow.js:71-97`.
