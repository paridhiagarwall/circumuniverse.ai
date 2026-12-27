# Buyer: planned journey

Nothing here is current behavior unless the row says so. Today: [AS_IS](../AS_IS/buyer.md). Gap numbers refer to [GAPS](../GAPS.md).

```mermaid
flowchart TD
    search[Search] --> compare[Compare products]
    compare --> inquiry[Inquiry]
    inquiry --> quote[Private quotation]
    search --> request[Request]
    request --> told[Suppliers are told]
    told --> quote2[Quotations]
    quote --> approve[Internal approval when needed]
    quote2 --> approve
    approve --> order[Order with contact and terms]
    order --> confirm[Supplier confirms]
    confirm --> delivered[Buyer confirms delivery]
    delivered --> rate[Rate]
    delivered --> dispute[Report a problem]
```

## Changes

|Change|Commands|Closes|Acceptance|
|---|---|---|---|
|Compare products|`catalog_compare`, `save_product`|None|Missing values say "Not given"|
|Order with parties, terms and thread|Not planned yet|G-03|Both sides can write after an order|
|Order steps: confirmed, delivered, cancelled, disputed|Not planned yet. `ticket_open` for disputes|G-20|Rating opens after delivery|
|Change, extend, close and copy a request|Not planned yet|G-21|Bidders are told about each change|
|Buyer team and approval limit|Not planned yet|G-25|A second member approves above the limit|

## Open questions

- Does the platform want to know about delivery, or only connect the parties?
