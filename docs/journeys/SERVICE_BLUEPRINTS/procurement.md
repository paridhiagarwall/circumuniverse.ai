# Procurement

Goal: a buyer turns a need into one recorded order. State: current.

|Step|Customer action|Screen|Front stage|Back stage|Service|Database|Integration|Notification|Automation|Money effect|Failure and recovery|
|---|---|---|---|---|---|---|---|---|---|---|---|
|1|Searches|Discover|Listings of verified suppliers|Sponsored listings come first|API state|`catalog` view|None|None|None|None|No result: clear the search or post a request|
|2|Posts a request|Requests|Request is open|None|API `rfq`|`requests`|None|None for suppliers (G-10)|None|None|Wrong text: post another one (G-21)|
|3|Waits|Requests|List of quotations|Suppliers look by chance|API `quote`|`quotes`, `deals`|None|In-app to the buyer: quote|Trigger creates the deal|None|No quotation: no help today|
|4|Compares|Requests|Totals with freight, terms and validity|None|API state|`quotes`, `quote_revisions`|None|None|None|None|Quotation expired: ask for a revision|
|5|Accepts|Requests|Request is ordered|Locks the request, updates all deals|API `accept`|`orders`, `requests`, `deals`|None|In-app to the winner: order|Triggers set won and lost|Records a value. No payment moves|New revision: 409, reload. Disabled deal owner: 500, no recovery (G-01)|
|6|Arranges payment and delivery|None (G-03)|None|Parties work outside the product|None|None|None|None|None|Outside the product|No contact details on the order|
|7|Rates the supplier|Orders|Stars|None|API `rate`|`supplier_ratings`|None|None|None|None|Cannot correct a rating|

## Weak points

- The product goes silent at steps 2 and 6. These are the start and the end of the transaction.
- Step 5 can fail because of a record in another company.
- The platform cannot see if an order was delivered.
