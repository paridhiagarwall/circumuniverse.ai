# State diagrams

Each diagram shows the current product, unless the title says "planned". Values and transitions come from the database constraints and from the code named in each file. Gap numbers refer to [GAPS](../GAPS.md).

Many records have no stored status, or a free-text status without a database check. Each file says so.

|Diagram|Is the status checked by the database?|
|---|---|
|[Business verification](business-verification.md)|No. Free text, set by commands|
|[Listing](listing.md)|No status. Computed from flags and the plan|
|[Deal](deal.md)|Yes. Check constraint and trigger|
|[RFQ](rfq.md)|No. Free text, set by commands|
|[Quotation](quotation.md)|No status. Computed|
|[Order](order.md)|No status|
|[Subscription](subscription.md)|Yes for our state. No for the provider status|
|[Payment event](payment-event.md)|Yes|
|[Refund](refund.md)|Yes|
|[Campaign](campaign.md)|No. Free text, set by one command|
|[Journey](journey.md)|Planned. No table exists|

Rendering was not tested. No Mermaid renderer is installed, so the syntax was checked by hand.
