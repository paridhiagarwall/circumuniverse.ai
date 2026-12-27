# Advertising

Goal: a supplier buys placement with a clear approval and a final report. State: current as a sandbox. No channel is connected and no money is spent.

|Step|Customer action|Screen|Front stage|Back stage|Service|Database|Integration|Notification|Automation|Money effect|Failure and recovery|
|---|---|---|---|---|---|---|---|---|---|---|---|
|1|Requests a campaign|Campaigns|"requested"|None|API `campaign`|`campaigns`|None|None (G-09)|None|Budget is a wish|No published listing: publish one first|
|2|Waits|Campaigns|None|Manager writes a proposal|API `advance`|`campaigns`|None|None|None|None|Bad request: manager cannot decline (G-15)|
|3|Approves or cancels|Campaigns|Proposal and budget|None|API `advance`|`campaigns`, `events`|None|None|None|Budget is approved|Wants a change: cancel and start again|
|4|Watches|Discover|Listing is first and marked "Sponsored"|Manager activates|API `advance`|`campaigns`|None|None|Placement stops after the last day|None|Listing hidden: 409|
|5|Reads inquiries|Leads|Inquiry from the campaign|Lead keeps the campaign id|API `lead`|`leads`, `deals`|None|In-app: inquiry|Trigger|None|Same as any inquiry|
|6|Wants to stop|Campaigns|None (G-15)|Manager can only complete it|API `advance`|`campaigns`|None|None|None|Spend is typed in|Ask the manager outside the product|
|7|Reads the result|Campaigns|Leads, qualified leads, spend|Manager enters the spend|API `advance`|`campaign_ledger`|None|None|None|Ledger row, no invoice|Wrong spend: cannot be corrected|

## Weak points

- Two people wait for each other and neither is told.
- The owner loses control after activation.
- An advertised listing can be deleted while the campaign stays active.
