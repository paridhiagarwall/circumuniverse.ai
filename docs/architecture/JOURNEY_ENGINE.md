# Journey engine

## Graph

```json
{"trigger":{"type":"event","event":"inquiry_received","once":true},
 "exit":{"field":"unanswered","op":"is","value":0},
 "start":"wait",
 "nodes":[{"id":"wait","type":"delay","hours":24,"next":"tell"},
          {"id":"tell","type":"message","title":"...","body":"...","page":"Leads","next":"end"},
          {"id":"end","type":"exit"}]}
```

|Trigger|Starts when|
|---|---|
|`event`|A trusted event happens|
|`segment`|A customer enters the segment after publication. `current: true` includes customers who are already in it|
|`daily`|Once a day after `hour`, India time, for verified organizations|

All triggers accept `rule`, `once` and `wait_days`. A customer has at most one active run in a journey.

Steps are `delay`, `condition`, `message`, `task` and `exit`. Validation refuses unknown steps, missing links, steps that nothing reaches, loops without a delay and more than 50 steps.

## States and versions

A journey is a draft, published, paused or archived. Publication copies the draft to `journey_versions`. A trigger refuses each change to that copy. A run keeps its version until it ends. Pause holds runs. Archive ends them.

## One pass

1. Read trusted events that are not handled and start matching runs.
2. Check segment and daily triggers.
3. Move due runs until each one waits or ends.
4. Delete old rows.

Before every step, the engine checks for a suspended account and for the exit rule. Before a message, it checks in this order:

1. The guidance preference. If it is off, the step is skipped.
2. Quiet hours, 21:00 to 08:00 India time. The step waits.
3. The daily limit of two messages. The step waits until the next day.

## Two workers

A worker locks the run and the organization until its transaction ends. Another worker skips a locked organization and returns later. The message and the new position of the run commit together, so neither can repeat without the other.

## Errors

An error undoes the whole move of that run. The next attempts follow after 2, 4, 8 and 16 minutes. The fifth failure ends the run as failed. Only the error code is stored. Other runs continue. A run also fails after 200 steps.

## Channels

Email, WhatsApp and push are listed as off. A table check keeps them off, and no code can send through them.
