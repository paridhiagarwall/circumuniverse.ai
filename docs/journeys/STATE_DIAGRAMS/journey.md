# Customer journey (planned)

This is the engagement automation, not a journey in this folder. No table, command or job function exists at `d2765fb`. The states below are a proposal for the owner of the engagement module. Correct this file when the migration lands.

```mermaid
stateDiagram-v2
    state "draft" as draft
    state "live" as live
    state "paused" as paused
    [*] --> draft: journey_save
    draft --> draft: journey_save or journey_test
    draft --> live: journey_publish
    live --> paused: journey_pause
    paused --> live: journey_publish
```

A run of one member could use these states.

```mermaid
stateDiagram-v2
    state "waiting" as waiting
    state "done" as done
    state "failed" as failed
    state "left early" as leftEarly
    [*] --> waiting: member enters
    waiting --> waiting: next step
    waiting --> done: goal reached or last step
    waiting --> failed: step fails after its retries
    waiting --> leftEarly: consent withdrawn or no longer in the segment
```

## Rules to keep

- `job_runs` already accepts the job name `engagement` (`backend/growth/023.sql:39`). No function runs under that name.
- Publishing needs `engage.publish`. Today only the admin role has it (`backend/growth/025.sql:9`).
- Testing must send nothing. Resuming must not repeat a step.
