# Payment event

Column: `provider_events.state`, with a check constraint (`backend/growth/011.sql:36`). Code: `backend/growth/provider-worker.js:78-150`.

```mermaid
stateDiagram-v2
    [*] --> queued: signed webhook for our subscription
    queued --> processed: checks pass
    queued --> ignored: event needs no money or refund record
    queued --> failed: check fails, or fifth attempt fails
    queued --> queued: temporary error, wait and retry
    failed --> queued: retry_event
    processed --> [*]
    ignored --> [*]
```

## Rules

- Waiting time grows from 30 seconds to one hour at most.
- An `ignored` event still updates the provider status and the grace date.
- An event for another product is answered with 200 and never stored. It has no state here.
- A repeated event changes nothing. The same id with another body returns 409.
- A charged event for a refunded payment opens a refund and becomes `failed`.
