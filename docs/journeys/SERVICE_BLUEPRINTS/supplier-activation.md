# Supplier activation

Goal: a new supplier has a published listing and answers its first inquiry. State: current.

|Step|Customer action|Screen|Front stage|Back stage|Service|Database|Integration|Notification|Automation|Money effect|Failure and recovery|
|---|---|---|---|---|---|---|---|---|---|---|---|
|1|Registers the business|Register|Form and errors|Hashes the password, queues mail|API `register`|`organizations`, `members`, `reviews`, `outbox`|None|Email with a token|None|None|Name or email exists: 409. Sign in or recover|
|2|Enters the token|Any workspace page|"Email confirmed"|None|API `confirm`|`confirmations`, `reviews`|Mail server|None|Mail worker, five attempts|None|Token expired: ask for another|
|3|Waits|Storefront|"Your storefront opens after business approval."|Admin checks the reference outside the product|API `verify` or `reject`|`organizations`, `reviews`, `events`|Business registry, by hand|None (G-09)|None|None|Returned: correct the reference and send it again|
|4|Writes the description|Storefront|Public storefront|None|API `store`|`organizations`|None|None|None|None|A colleague saved first: 409, reload|
|5|Publishes a listing|Storefront, Discover|Listing is live at once|None. No check before publication|API `list`|`listings`|None|None|None|Counts toward the plan limit|Limit reached: 409, upgrade or delete|
|6|Adds a photo|Storefront|Photo on the listing|Checks type and size from the bytes|API `listing_image`|`listing_images`|None|None|None|None|Wrong file: 400, choose another|
|7|Reads the first inquiry|Notifications, Leads|Unread number|Trigger creates the contact and the deal|API `lead` from the buyer|`leads`, `deals`, `contacts`, `notifications`|None|In-app: inquiry|Database triggers|None|Supplier does not sign in: nothing reminds it|
|8|Replies|Leads|Message in the thread|None|API `message`|`messages`|None|In-app: message|None|None|Send fails: retry the same form|

## Weak points

- Step 3 has no expected time, no owner and no notice. This is the longest wait.
- Step 7 depends on the supplier opening the product.
- The admin does the check outside the product and records no evidence for an approval.
