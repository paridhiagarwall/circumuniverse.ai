# Advertising: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/advertising.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    request[Requested] --> proposal[Proposed]
    request --> declined[Declined with a reason]
    proposal --> approved[Approved]
    approved --> active[Active]
    active --> stopped[Stopped by the owner]
    active --> ended[Last day, spend is due]
    stopped --> report[Completed]
    ended --> report
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Decline, stop and automatic end|`advance` with new states|G-15|Each new state is in the database check|
|Notice at each step|Trigger|G-09|The person who must act is told|
|Warning before an advertised listing is deleted|`catalog_archive`|G-15|The campaign stops with the listing|

## Open questions

- Who bears the cost when a campaign stops early?
