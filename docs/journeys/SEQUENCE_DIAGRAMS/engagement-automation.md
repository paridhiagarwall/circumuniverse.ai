# Engagement automation (planned)

Nothing in this diagram exists at `d2765fb`, except the scheduler endpoint and the `job_runs` table. It is a proposal for the owner of the engagement module.

```mermaid
sequenceDiagram
    actor E as Engagement manager
    participant A as API
    participant D as Database
    actor P as Publisher
    participant J as Scheduled job
    actor C as Customer
    E->>A: segment_save, then segment_preview
    A-->>E: Number of members and a small sample
    E->>A: journey_save
    E->>A: journey_test with a synthetic member
    A-->>E: Path, nothing is sent
    P->>A: journey_publish
    A->>D: Journey is live, audit row
    J->>D: Find members who enter or whose wait is over
    J->>D: Check consent, frequency limit and goal
    alt Allowed
        J->>D: Write one in-app notification and the run step
        D-->>C: Notification
        C->>A: Does the open task
        A->>D: Real record closes the run
    else Not allowed
        J->>D: Record the reason and skip
    end
    E->>A: journey_runs
    E->>A: journey_pause when needed
```

Email, SMS, WhatsApp and push need separate approval. Only in-app messages are safe today. `notifications.kind` accepts four values, so a new kind needs a migration (`backend/growth/018.sql:36`).
