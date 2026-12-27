# Gaps and defects

Found by reading the code at `d2765fb` and running it on a private local stack with synthetic data. The list is ranked. Work the top first.

**How each gap was checked**

- **Reproduced**: a throwaway script or browser run showed the behavior. The scripts are not in the repository.
- **Code**: read from the code only. Not run.

**Severity**

- **Critical**: a core transaction fails for a user who did nothing wrong.
- **High**: a user is stuck, misled, or exposed, and has no way forward in the product.
- **Medium**: wrong or missing behavior with a workaround.
- **Low**: confusing, but the task can be finished.

Pages that other engineers are building now are not counted as defects. See [TO_BE](TO_BE/README.md).

## Status after integration

"Fixed" means that the change is merged locally and an automated test covers it. No person has confirmed any of them.

|Status|Gaps|Proof|
|---|---|---|
|Fixed|G-01, G-22, G-23, G-41|`crm-scenario.js`, `accessibility.mjs`|
|Fixed|G-02, G-12, G-26, G-34, G-35, G-40, G-42, G-43, G-45|`workspace-journey.mjs`|
|Fixed|G-03, G-10, G-11, G-20, G-21, G-32, G-38|`procurement-scenario.js`, `inbox-scenario.js`, `procurement-journey.mjs`|
|Fixed|G-04, G-08, G-13, G-17, G-19, G-28, G-29, G-33, G-39|`account-scenario.js`, `account-journey.mjs`|
|Fixed|G-05, G-27|`console-scenario.js`|
|Fixed|G-06, G-07, G-31, G-46|`provider-scenario.js`|
|Fixed|G-09|`inbox-scenario.js`. Security notices have no sender yet|
|Fixed|G-15|`advertising-scenario.js`|
|Fixed|G-16|`accessibility.mjs` uses each page|
|Fixed|G-36, G-37|`email-check.js`, `growth/verify.sh`. The workflow has not run on GitHub|
|Partly fixed|G-18|Records stay visible. Acceptance of a suspended supplier's quotation is SEC-10 in [the security audit](../security/SECURITY_AUDIT.md)|
|Partly fixed|G-30|The plan page shows the date, and cancelling keeps paid time. The older sandbox refund rule is unchanged|
|Open|G-14|Needs provider test mode. Must close before live payments|
|Open|G-24, G-25|One person belongs to one company with one type. Confirm the need in interviews first|
|Open|G-44|The quick listing form can overwrite a colleague's edit. The Products page already refuses a stale edit|

Known limits of the fixes: a sole owner or a sole administrator who loses the authenticator and all codes has no way back inside the product. A closed company cannot be opened again.

## Critical

### G-01 A revoked salesperson can block a buyer from accepting any quotation

- **Where:** `backend/growth/024.sql:48-57` (`guard_deal`), `backend/growth/024.sql:99-103` (`crm_feed`), `backend/growth/app.js:653`
- **What happens:** `guard_deal` runs on every deal update and refuses an owner who is disabled. When a buyer accepts a quotation, `crm_feed` updates the deal of every bidder. If one bidder assigned its deal to a salesperson and later revoked that person, the update fails. The whole acceptance rolls back. The buyer sees "Could not process request" with status 500. The buyer cannot fix it, because the bad record belongs to another company. `revise_quote` fails the same way for the supplier. `qualify` uses the same trigger (code).
- **Checked:** Reproduced with public commands only: `invite`, `join`, `crm_save_deal`, `revoke`, `accept`.
- **When it bites:** `crm_save_deal` is live on the server. Exposure grows when the Pipeline page ships.
- **Acceptance test:** Two suppliers quote one request. The losing supplier assigns its deal to a salesperson, then revokes that person. The buyer accepts the other quotation. Expect 200, one order, and the losing deal at `lost`. Then expect `revise_quote` and `qualify` to work for a supplier with a revoked deal owner.
- **Direction:** Check the owner only when the owner changes, as `guard_task` already does (`024.sql:75`).

## High

### G-02 "Save stage" on the Leads page calls a command that no longer exists

- **Where:** `growth/main.jsx:1359-1376`, `backend/growth/state.js:189-193`, `backend/growth/024.sql:118`
- **What happens:** The form posts `track_lead`. The server returns 404 "Unknown action". The page also reads `l.tracking`, but the state now returns `l.deal`, so every lead shows "Pipeline: new". A supplier cannot record a stage or a private note. The pricing page promises both, and the Solutions page tells distributors to move each lead "from new to won or lost" (`growth/site/Pages.jsx:47`, `growth/site/content.js:28`).
- **Checked:** Reproduced in a browser. The existing browser journey passes because it never presses "Save stage".
- **Acceptance test:** On Leads, choose "contacted" and save. Reload. The lead shows "contacted" and `deal_activity` has one stage row.

### G-03 After an order, buyer and supplier cannot reach each other

- **Where:** `backend/growth/state.js:150-154`, `growth/main.jsx:1397-1400`, `backend/growth/002.sql:90-93`, `backend/growth/018.sql:4-7`
- **What happens:** The order shows a number, a title, a total and a date. It does not show the other company, the quantity, the freight or the terms. Contact email and messages exist only for inquiries. A pair that met through a request for quotation has no contact channel. The FAQ says they "settle payment and delivery directly" (`growth/site/content.js:16`).
- **Checked:** Reproduced in a browser for both sides.
- **Acceptance test:** Accept a quotation from a supplier with no earlier inquiry. Both sides see the other company, quantity, freight, terms and a consented contact or message thread on the order.

### G-04 A suspended business gets a wrong message or none, and loses its records

- **Where:** `growth/main.jsx:474`, `growth/main.jsx:1098-1099`, `growth/route.js:15-18`, `backend/growth/app.js:494-506`, `backend/growth/app.js:627`, `backend/growth/provider-lifecycle.js:16`
- **What happens:** A suspended supplier reads "Your storefront opens after business approval". A suspended buyer sees no message. `suspend` stores no reason and sends no notice. The business cannot download its data, open its billing page or request a cancellation while its paid subscription may continue. There is no appeal.
- **Checked:** Reproduced in a browser and through the API (`export` 403, cancellation request 403).
- **Acceptance test:** Suspend with a required reason. The owner signs in, sees the reason and the appeal route, can export data, and can request cancellation. All trading commands still return 403.

### G-05 New platform roles can sign in without an authenticator

- **Where:** `backend/growth/mfa.js:12`, `backend/growth/025.sql:9-19`
- **What happens:** Only `admin` and `ads` must use MFA. The nine other staff roles, including `finance`, `security` and `support`, can sign in with a password only, and can disable MFA.
- **Checked:** Reproduced for `finance`: `mfa_status` returns `required: false`. No command creates these accounts yet, so this is latent until `staff_invite` ships.
- **Acceptance test:** For every role in `role_permissions`, sign-in without a factor returns 401 and `mfa_disable` returns 403.

### G-06 A halted or unpaid subscription blocks every new checkout

- **Where:** `backend/growth/provider-api.js:36-37`, `backend/growth/011.sql:25-26`, `backend/growth/provider-worker.js:132-134`, `growth/main.jsx:324`, `growth/main.jsx:1495`
- **What happens:** An intent closes only when the provider reports `cancelled`, `completed` or `expired`. A `halted` or `paused` subscription, or a checkout that nobody paid, stays `ready`. A second checkout then returns 409, also for another plan. No command cancels an intent. The supplier stays on Free. In `razorpay_test` mode the old checkout link is still shown. In fixture mode there is no link.
- **Checked:** Reproduced through the API for a halted, lapsed intent and for a 60-day-old unpaid intent.
- **Acceptance test:** An owner with an unpaid or halted intent starts over. The old intent closes, the new one is created, and a late payment on the old one is held for review.

### G-07 An uncertain checkout can block a supplier for good, and "Contact support" leads nowhere

- **Where:** `growth/main.jsx:1514`, `growth/site/Pages.jsx:272`, `backend/growth/provider-ops.js:28-34`, `backend/growth/provider-lifecycle.js:22`
- **What happens:** After a timeout the intent becomes `uncertain`. The page says "Contact support". There is no support address or page. An operator can bind the intent to an existing provider subscription. If the provider never created one, no operation releases the intent.
- **Checked:** Block reproduced (409 on checkout, 404 on review request). Missing release operation: code.
- **Acceptance test:** An operator confirms that no provider subscription exists and closes the intent with a reason. The owner can then prepare a new checkout. The page offers a working support action.

### G-08 A lost authenticator with lost recovery codes locks the account for good

- **Where:** `backend/growth/mfa.js:74-82`, `backend/growth/mfa.js:147-148`, `backend/growth/identity.js:103-109`
- **What happens:** Password reset does not touch the factor. No reset command or operator tool exists. A salesperson can be re-invited, which clears the factor (`backend/growth/014.sql:18-21`). An owner, a buyer or a platform user cannot. A new platform account also cannot enroll, because enrollment needs a session and sign-in needs a factor. Only the seed script can set the first factor.
- **Checked:** Code.
- **Acceptance test:** A second authorized staff member approves a factor reset. All sessions end, the event is audited, and the user must enroll again before other actions. A newly invited staff member can enroll during the invitation.

### G-09 Important decisions are silent

- **Where:** `backend/growth/016.sql:17-27`, `backend/growth/018.sql:36`, `backend/growth/app.js:369-389`, `backend/growth/app.js:714-757`
- **What happens:** Notifications exist for four events: inquiry, quotation, order and message. There is none for a business approved, returned, suspended or restored, a hidden listing, a campaign step, a billing or refund decision, or a plan that lapses. A user must open the right page to find out.
- **Checked:** Reproduced for campaign and moderation. Others: code.
- **Acceptance test:** For each decision, the affected organization has one unread notification that opens the right page. A replay creates no second one.

### G-10 Suppliers are not told about a new request, and losing bidders are not told the result

- **Where:** `backend/growth/016.sql:19-25`, `growth/main.jsx:1223`
- **What happens:** The buyer reads "Shared with verified suppliers". Suppliers get no notification. A request can expire unseen. When a buyer accepts one quotation, the others get no message.
- **Checked:** Reproduced.
- **Acceptance test:** Posting a request notifies each eligible supplier once. Acceptance notifies the winner and each losing bidder. The losing message shows no competitor price.

### G-11 An inquiry cannot become a quotation or an order

- **Where:** `backend/growth/app.js:584-598`, `growth/main.jsx:1339-1386`, `growth/site/Home.jsx:20-26`
- **What happens:** `quote` needs a request. A supplier cannot send a price from an inquiry. The buyer must post a new request, which every verified supplier can see. The home page shows one inquiry moving from "New" to "Quoted" to "Won".
- **Checked:** Code, and seen on the Leads page.
- **Acceptance test:** From an inquiry, a supplier sends a quotation that only that buyer can see. The buyer accepts it. One order exists and the same deal is `won`.

### G-12 A visitor who wants to act is dropped without a next step

- **Where:** `growth/main.jsx:885-919`, `growth/main.jsx:168-173`, `growth/site/Pages.jsx:229`, `growth/site/Site.jsx:73`
- **What happens:** A signed-out visitor sees listings with no inquiry button and no prompt to join. "Request a campaign" opens `/app/#/campaigns`, which changes to Discover with no message. "Open workspace" does the same for a pending business and for platform staff, who have no Dashboard. After sign-in the original page is lost.
- **Checked:** Reproduced in a browser.
- **Acceptance test:** A signed-out visitor sees "Join to send an inquiry" on each listing. A protected link asks for sign-in and then opens the requested page.

### G-13 Hiding a listing cannot be undone and is never explained

- **Where:** `backend/growth/app.js:391-399`, `growth/main.jsx:1149`, `growth/main.jsx:920-927`
- **What happens:** `moderate` only hides. No command shows the listing again. No reason is asked. The supplier sees "Hidden", the same word used when a listing is over the plan limit. The supplier can delete it and publish the same text again, so the decision is also easy to avoid.
- **Checked:** Reproduced through state (`visible: false`, `published: false`, no notification). Missing command: code.
- **Acceptance test:** Hiding needs a reason. The supplier sees the reason and can ask for a review. An authorized reviewer can restore the listing. "Over plan limit" has its own label.

### G-14 A supplier cannot cancel or change a provider subscription

- **Where:** `growth/main.jsx:305`, `backend/growth/provider-lifecycle.js:28`, `backend/growth/provider-api.js:35`
- **What happens:** A cancellation request records a review and changes nothing. The page says so. A plan change is refused with "paid plan changes require review", but no such review exists. This is a known limit and live payments are off. It must close before live payments start.
- **Checked:** Reproduced.
- **Acceptance test:** Cancel at period end stops the next charge, keeps access until the paid date, and can be undone before that date. An upgrade shows its price and date before the owner confirms.

### G-15 Nobody can stop, decline or automatically end a campaign

- **Where:** `backend/growth/app.js:714-735`, `backend/growth/app.js:526-535`, `backend/growth/022.sql:43`
- **What happens:** The owner cannot cancel an `active` campaign. The advertising manager cannot decline a request. After the last day the placement stops, but the campaign stays `active` until someone completes it by hand. A supplier can delete the advertised listing and the campaign stays `active`.
- **Checked:** Reproduced for all four.
- **Acceptance test:** The owner stops an active campaign and sees the spend to that point. The manager declines with a reason. A campaign past its end date moves to a state that asks for final spend.

## Medium

|ID|Gap|Where|Checked|Acceptance test|
|---|---|---|---|---|
|G-16|Pipeline, Contacts and Tasks are in the menu but show "This page is being built". Their commands work.|`growth/workspace/registry.js:7-9`, `growth/workspace/crm.jsx:2`, `growth/main.jsx:1721`|Reproduced|Each menu entry opens a working page, or is not shown.|
|G-17|Password recovery for a disabled member returns 500. Unknown and active addresses return 200. The difference reveals disabled accounts.|`backend/growth/identity.js:55-58`, `backend/growth/009.sql:68-72`|Reproduced|All three addresses return the same status and body.|
|G-18|When a supplier is suspended, the buyer loses its quotations, inquiries and messages from view, but `accept` still creates an order from its quotation.|`backend/growth/state.js:122`, `backend/growth/state.js:133`, `backend/growth/app.js:638-642`|Reproduced|Accepting returns 409. Old records stay readable and show "Suspended".|
|G-19|Admin billing review cards do not name the business.|`growth/main.jsx:311-315`, `backend/growth/provider-api.js:19`|Code|Each card shows the business, plan and payment.|
|G-20|An order has no status. A buyer can rate one second after acceptance. The rating comment is stored but nobody can read it.|`backend/growth/001.sql:31-32`, `backend/growth/app.js:468-483`, `growth/main.jsx:1400-1412`|Reproduced|Rating opens after the buyer confirms delivery. The supplier can read the comment.|
|G-21|A buyer cannot cancel, change, extend or repost a request, or decline a quotation. A supplier cannot withdraw one.|`backend/growth/app.js:572-598`, `backend/growth/002.sql:52`|Code|Closing a request notifies its bidders and refuses later quotations.|
|G-22|A deal can disagree with the order. A deal marked `lost` by hand stays `lost` after the buyer accepts. A deal marked `won` by mistake can never move.|`backend/growth/024.sql:52-53`, `backend/growth/024.sql:101`|Reproduced (lost). Won: covered by `crm-scenario.js:50`|An order always sets its deal to `won`. A manual win without an order can be reopened.|
|G-23|A contact added or imported by email is not linked to the buyer. A later quotation creates a second contact without an email.|`backend/growth/024.sql:77-84`|Reproduced|Import, then inquiry, then quotation leaves one contact.|
|G-24|An invitation to an address that already has an account can be sent but never accepted. The person sees "This record already exists."|`backend/growth/team.js:87-111`, `backend/growth/014.sql:14-16`, `backend/growth/app.js:835-836`|Reproduced|The invited person gets a clear explanation, or can join a second organization.|
|G-25|One organization is a supplier or a buyer, never both. A wholesaler needs two organizations and two email addresses. A buyer cannot invite a colleague.|`backend/growth/001.sql:6`, `backend/growth/team.js:81`, `backend/growth/app.js:238`|Code|One organization can hold both capabilities. A buyer owner can invite a colleague.|
|G-26|"Start your business" opens a form with "buyer" selected. The type cannot be changed later. The plan chosen on the pricing page is lost.|`growth/main.jsx:967-971`, `growth/site/Pages.jsx:31`, `growth/site/Home.jsx:194`|Reproduced (default). Rest: code|The form asks for the type with no default. The chosen plan is offered after approval.|
|G-27|Staff roles hold permissions that existing pages and commands ignore. A `verifier` cannot verify.|`backend/growth/app.js:371`, `backend/growth/app.js:392`, `backend/growth/app.js:496`, `backend/growth/app.js:663`, `growth/route.js:19`|Reproduced for `verify`|Each command checks the named permission. Row security agrees with it.|
|G-28|"Download my organization's data" leaves out messages, ratings, campaigns, payments, contacts, deals and tasks.|`backend/growth/app.js:626-635`|Code|The file lists every table that holds the organization's records, or names what is left out.|
|G-29|No one can close an account or an organization. The legal page says so and gives no contact.|`growth/site/Pages.jsx:294`|Code|An owner asks for closure, sees what is kept and why, and gets a confirmation.|
|G-30|The simulator shows no paid-until date. Cancelling ends paid access at once. Refunding one renewal also removes the earlier paid month.|`growth/main.jsx:1420-1427`, `backend/growth/billing.js:177`, `backend/growth/022.sql:61`|Reproduced|Refunding month 2 leaves month 1 active until its end date. The date is visible.|
|G-31|The webhook ignores `subscription.paused`, `subscription.resumed` and any expiry event, and nothing polls the provider. A paused subscription keeps its old status.|`backend/growth/razorpay-webhook.js:5`, `backend/growth/jobs.js:13-16`|Code|A scheduled check updates the status of each open intent.|
|G-32|A buyer can send one inquiry per listing, for ever. A new need gets "This record already exists."|`backend/growth/001.sql:25`, `backend/growth/app.js:835-836`|Covered by `flow.js:220`|The buyer is sent to the open thread, or can start a new need.|
|G-33|The review queue shows the newest business first and mixes all statuses. The oldest pending business is on the last page.|`backend/growth/state.js:173`, `growth/main.jsx:1661-1668`|Code|Pending businesses come first, oldest first, with waiting time.|
|G-34|A salesperson whose owner has not written a description sees an empty Storefront page.|`growth/main.jsx:1102-1145`, `backend/growth/app.js:412`|Reproduced|The page says that the owner must publish the storefront first.|
|G-35|An expired session moves the user to Discover with no message when a page loads. Unsaved text is lost.|`growth/main.jsx:161-173`|Code|The user sees "Your session ended", signs in, and returns to the same page.|
|G-36|Account emails contain a token but no link and no page name.|`backend/growth/email.js:33`|Code|Each email names the page and links to it. The token never enters a server log.|
|G-46|Provider payments write no event. The admin totals count only the simulator's `subscription_started`, so real subscriptions are missing.|`backend/growth/provider-worker.js:115-129`, `backend/growth/state.js:177-180`|Code|One settlement for a new plan writes one `subscription_started` event.|
|G-37|The CRM scenario test does not run in continuous integration.|`.github/workflows/growth.yml:96-108`, `backend/growth/crm-scenario.js:5`|Code. The test passes locally|CI runs every `*-scenario.js` file.|

## Low

|ID|Gap|Where|Checked|Acceptance test|
|---|---|---|---|---|
|G-38|Accepting an expired quotation, or qualifying a lead twice, returns 403 "Access denied" and writes a `denied` audit row.|`backend/growth/app.js:643`, `backend/growth/app.js:564-570`|Reproduced|Both return 409 with a clear reason and no denial row.|
|G-39|A `denied` audit row does not say which command was refused.|`backend/growth/app.js:822-828`|Code|The row stores the command name.|
|G-40|The storefront page of a supplier with no visible listing has no name or description.|`growth/main.jsx:416`, `growth/main.jsx:778-779`|Reproduced|The page shows the supplier and an empty state.|
|G-41|Contacts and tasks cannot be deleted. A task cannot be edited.|`backend/growth/crm.js:88-145`, `backend/growth/024.sql:38-41`|Covered in part by `crm-scenario.js:73`|A contact can be erased on request and leaves no personal data in deals.|
|G-42|After "Refresh and retry" the page keeps the old data and has no refresh button on Requests.|`growth/main.jsx:231-238`|Code|A 409 reloads the record and keeps the typed values.|
|G-43|"Inquiry sent" looks only at the 25 inquiries on the current page. A buyer with more sees the form again.|`growth/main.jsx:890`, `backend/growth/state.js:120-124`|Code|The listing itself says whether this buyer has an inquiry.|
|G-44|Two colleagues who edit one listing overwrite each other without a warning.|`backend/growth/app.js:508-523`|Code|The second save returns 409.|
|G-45|At the listing limit, sales staff are told to "Upgrade in Membership". They cannot open that page.|`backend/growth/app.js:423`, `growth/route.js:17`|Code|Sales staff are told to ask the owner.|

## What is good and should stay

- One acceptance wins when two arrive together (`flow.js:268-276`).
- Foreign organizations cannot read or change records (`flow.js:187-219`).
- Webhooks for another product on the same merchant account change nothing (`provider-scenario.js:60-65`).
- Repeated payment failures do not extend grace (`provider-scenario.js:201-216`).
- A lost checkout response never creates a second subscription (`provider-scenario.js:217-239`).
