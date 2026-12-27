# Subscription

Two records matter. `provider_intents.state` is ours and has a check constraint (`backend/growth/011.sql:18`). `organizations.plan`, `ends` and `grace_until` decide access.

## Provider intent

```mermaid
stateDiagram-v2
    [*] --> queued: provider_checkout
    queued --> working: worker claims it
    working --> ready: provider returns a valid subscription
    working --> uncertain: timeout, invalid answer, or 10 minutes pass
    working --> failed: provider surely created nothing
    uncertain --> ready: bind_intent
    uncertain --> closed: bind_intent to an ended subscription
    ready --> closed: provider says cancelled, completed or expired
    failed --> [*]
    closed --> [*]
```

- A unique index allows one intent per organization in `queued`, `working`, `ready` or `uncertain` (`backend/growth/011.sql:25-26`). `failed` and `closed` allow a new checkout.
- `ready` covers unpaid, active, pending, halted and paused subscriptions. `provider_status` tells them apart. It has no check constraint. The worker accepts `created`, `authenticated`, `active`, `pending`, `halted`, `cancelled`, `completed`, `expired` and `paused` (`backend/growth/provider-worker.js:6`).
- `halted` and unpaid intents never leave `ready` by themselves (G-06). `uncertain` has no exit when no provider subscription exists (G-07).

## Access

The rule is `plan_now` (`backend/growth/022.sql:38`). Nothing runs on a timer.

```mermaid
stateDiagram-v2
    state "Free" as free
    state "Paid" as paid
    state "Paid, in grace" as grace
    [*] --> free: register
    free --> paid: verified settlement
    paid --> paid: next settlement
    paid --> grace: paid date passes while the provider status is pending
    grace --> paid: settlement
    grace --> free: grace date passes, or the status is no longer pending
    paid --> free: paid date passes, or refund decision "ended"
```

- Grace is 3 days by default. It counts from the paid date, not from the notice of failure.
- In simulator mode, `billing` moves between Free, Pro and Scale at once, and a cancellation ends access at once (G-30).
- Trial, Starter, annual billing, seats, cancellation at period end and reactivation are planned.
