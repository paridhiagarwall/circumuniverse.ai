# Event engine

`product_events` describes what customers did. The audit table `events` stays separate. Names are in the [event dictionary](../analytics/EVENT_DICTIONARY.md).

## Trusted events

A trigger on `events` maps audit actions to product events. A trigger on `organizations` reports plan changes, so the local simulator and the payment worker give the same result. Both run in the business transaction. A rollback removes the event too.

Each event has a unique key. Billing keys hold the billing revision, so two reports of one change count once. A trial is not a subscription.

## Client events

`track_use` accepts six names, a known page name or the number of a visible record. A repeat within five minutes counts once. A table check stops a client event from using a trusted name. A client event cannot start a journey. Staff use is ignored.

## Position of the engine

The engine marks each trusted event in the `handled` column. A "last number read" would miss a transaction that receives a low number and commits late. A stored transaction number would break after a restore. The mark has neither problem.

An event that happened before publication, or while the journey was paused, does not start a run.

## Retention

Each engine pass deletes at most 1,000 product events and 1,000 finished runs older than 180 days.
