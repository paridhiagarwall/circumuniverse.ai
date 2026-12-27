# Engagement: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/engagement.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    data[Real records] --> segment[Segment]
    segment --> journey[Journey draft]
    journey --> test[Test with a synthetic member]
    test --> publish[Publish by a second person]
    publish --> check{Consent and limit}
    check -->|yes| message[In-app message]
    check -->|no| skip[Skip with a reason]
    message --> goal[Goal reached]
    goal --> leave[Member leaves the journey]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Segments|`segments_list`, `segment_save`, `segment_preview`|None|The preview shows a number and a small sample|
|Journeys|`journeys_list`, `journey_save`, `journey_test`, `journey_publish`, `journey_pause`, `journey_runs`|None|A test sends nothing. A pause stops the next step|
|Preferences|`guidance_preference`|None|Turning it off stops guidance, not transaction notices|
|More kinds of notification|Migration|G-09|The kind check and the page labels change together|

## Open questions

- Which messages are transactional and which need consent?
