# Listing

A listing has no status column. The state below comes from `visible`, `removed` and the plan limit. The public rule is the `catalog` view (`backend/growth/022.sql:43`). Commands: `backend/growth/app.js:391-437` and `backend/growth/app.js:508-535`.

```mermaid
stateDiagram-v2
    state "Published" as published
    state "Over plan limit" as over
    state "Hidden by admin" as hidden
    state "Deleted" as deleted
    [*] --> published: list
    published --> over: plan lapses or is reduced
    over --> published: plan grows or an older listing leaves
    published --> hidden: moderate
    published --> deleted: remove_listing
    over --> hidden: moderate, by API only
    over --> deleted: remove_listing
    hidden --> deleted: remove_listing
    deleted --> [*]
```

## How each state is stored

|State|visible|removed|Within plan limit|
|---|---|---|---|
|Published|true|empty|Yes|
|Over plan limit|true|empty|No|
|Hidden by admin|false|empty|Not counted|
|Deleted|false|date set|Not counted|

## Rules

- The oldest listings stay inside the limit.
- A suspended or unverified business has no published listing. The stored values do not change.
- `edit_listing` keeps the state.
- The page shows "Hidden" for both "Over plan limit" and "Hidden by admin". No command leaves "Hidden by admin" except deletion (G-13).
- There is no draft state. Draft, archive and restore are planned with `catalog_save`, `catalog_archive` and `catalog_restore`.
