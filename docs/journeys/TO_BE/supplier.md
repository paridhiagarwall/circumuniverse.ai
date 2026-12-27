# Supplier: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/supplier.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    products[Products] --> live[Live listing]
    live --> inquiry[Inquiry]
    request[New request with an alert] --> quote
    inquiry --> deal[Deal with an owner and a task]
    deal --> quote[Quotation]
    quote --> order[Order with contact and terms]
    quote --> lost[Not chosen, supplier is told]
    lost --> learn[Reason in the pipeline]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Pages for deals, contacts and tasks|`crm_board`, `crm_move`, `crm_contacts`, `crm_tasks` and the other `crm_` commands. They exist|G-02, G-16|Every deal can be moved with a keyboard|
|Revoking a person never blocks a deal|`revoke`, trigger|G-01|Acceptance works after a revocation|
|Quotation from an inquiry|`quote`|G-11|Only that buyer sees it|
|Alert for new requests|Trigger|G-10|One alert for each eligible supplier|
|Product management|`catalog_list`, `catalog_save`, `catalog_archive`, `catalog_restore`, `catalog_import`, `catalog_export`|G-13, G-44|Each state has its own label. A stale save is refused|

## Open questions

- Which suppliers are eligible for a request: by category, by city, or all?
