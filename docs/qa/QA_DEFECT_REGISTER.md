# QA defect register

Task CU-QA-001. Commit reviewed: `8e33c3c`. Retested on `360ddf4` (`rebuild/growth` with the fixes), 28 December 2026. File and line numbers of QA-01 to QA-22 refer to `8e33c3c`.

An AI reviewer (Claude) found these defects. It did not write the product code. This is not acceptance by a person.
All tests ran on this computer with synthetic data. The findings of the [security audit](../security/SECURITY_AUDIT.md) are not repeated here.

QA found 22 defects in the first review: 1 high, 10 medium and 11 low. The orchestrator fixed them. QA then tested each fix again and did not change product code.

**Result on `360ddf4`:** 20 are closed. QA-15 and QA-20 are open. The retest found 5 new defects, QA-23 to QA-27: 2 medium and 3 low. So 7 are open, and none is high.

**After that report:** the orchestrator fixed QA-20 and QA-23 to QA-27 in `12fb74e`. A test covers each one. The owner stopped the QA agent before it gave a verdict on these six fixes and on the new sign-up flow, so their independent retest is pending. QA-15 stays open.

The sections of closed defects describe the state before the fix.

| ID | Severity | Defect | Status |
|---|---|---|---|
| QA-01 | High | A form saves into the business of another account | Closed in `360ddf4` |
| QA-02 | Medium | A repeat after a lost registration answer ends in a dead end | Closed in `360ddf4` |
| QA-06 | Medium | An expired quotation is marked as the lowest open total | Closed in `360ddf4` |
| QA-17 | Medium | Products shows a wrong price and SKU, because two texts touch | Closed in `360ddf4` |
| QA-14 | Medium | The security suite stops at its first step, so its checks do not run | Closed in `360ddf4` |
| QA-03 | Medium | Refresh and Back lose an open request or order | Closed in `360ddf4` |
| QA-05 | Medium | A notice stays unread after it is opened | Closed in `360ddf4` |
| QA-12 | Medium | Mark all read on an older page leaves the newer notices unread | Closed in `360ddf4` |
| QA-04 | Medium | A buyer has a public storefront | Closed in `360ddf4` |
| QA-11 | Medium | Campaign results accept a date before the campaign | Closed in `360ddf4` |
| QA-13 | Medium | The journey editor drops unsaved work without a question | Closed in `360ddf4` |
| QA-07 | Low | A pending supplier does not read that the review is open | Closed in `360ddf4` |
| QA-08 | Low | A failure shows a program error | Closed in `360ddf4` |
| QA-15 | Low | Reload does not repair a page that first opened without a network, in an older WebKit | Open |
| QA-16 | Low | A request with a cancelled order stays under Ordered | Closed in `360ddf4` |
| QA-10 | Low | A long title breaks Advertising at 320 px | Closed in `360ddf4` |
| QA-20 | Medium | The unread mark never shows at its conversation in Inbox | Fixed in `12fb74e`, independent retest pending |
| QA-09 | Low | Every workspace page has the same document title | Closed in `360ddf4` |
| QA-18 | Low | A duplicate gets a message that does not say what is wrong | Closed in `360ddf4` |
| QA-19 | Low | The request limit is shown as a connection problem | Closed in `360ddf4` |
| QA-21 | Low | MFA setup asks for a code that cannot exist yet | Closed in `360ddf4` |
| QA-22 | Low | Wrong plural | Closed in `360ddf4` |
| QA-23 | Medium | The Back button of the browser drops unsaved journey work without a question | Fixed in `12fb74e`, independent retest pending |
| QA-25 | Medium | A live product can take a title that looks the same as a hidden one | Fixed in `12fb74e`, independent retest pending |
| QA-24 | Low | Inbox does not say why the text is gone after another account signed in | Fixed in `12fb74e`, independent retest pending |
| QA-26 | Low | A request for one piece says 1 units | Fixed in `12fb74e`, independent retest pending |
| QA-27 | Low | Open on a notice waits for the server without a sign | Fixed in `12fb74e`, independent retest pending |

A `todo` test shows the wanted behaviour and fails today. It does not fail the suite. After a fix, `qa-fixes-journey` prints `FIXED`: change `todo` to `step`.

## QA-01 A form saves into the business of another account

- **Severity:** High. **Status:** Closed in `360ddf4`.
- **Where:** `growth/main.jsx:67-79` (`api`), `backend/growth/app.js` (session lookup only)
- **Reproduce:** 1. Sign in as supplier A in tab 1 and open Storefront. 2. Sign in as supplier B in tab 2 of the same browser. 3. In tab 1, fill the listing form and select Publish listing.
- **Expected:** Tab 1 refuses, says that another account is signed in, and refreshes.
- **Actual:** The listing is saved in business B. Tab 1 shows Saved.
- **Direction:** Send the member id that the page shows with each command. Answer 409 when it differs from the session.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-02 A repeat after a lost registration answer ends in a dead end

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/creates.js:3`, `growth/workspace/common.js:57`, `backend/growth/app.js:658`
- **Reproduce:** 1. Fill Register. 2. Let the server save it, but drop the answer. 3. The page says to retry the same form. Select Register again.
- **Expected:** The page says that the account exists and offers Sign in.
- **Actual:** `This record already exists.` There is no next step. The account was created.
- **Direction:** Give `register` an own answer that names the next step. Take SEC-07 into account: do not confirm that an address exists to strangers.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-06 An expired quotation is marked as the lowest open total

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/procurement/Comparison.jsx:12-15`
- **Reproduce:** 1. A request has two quotations, ₹100 and ₹200. 2. The ₹100 quotation expires. 3. The buyer opens the request.
- **Expected:** ₹200 has the mark. An expired offer has none.
- **Actual:** The expired ₹100 has the mark `Lowest open total`. The buyer cannot accept it.
- **Direction:** Leave out quotations past their valid date. The row already knows that it is expired.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-17 Products shows a wrong price and SKU, because two texts touch

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/catalog/Products.jsx:50-52`, `growth/workspace/catalog/catalog.css:86` (the rule covers `.items small` only)
- **Reproduce:** 1. Give a product at ₹42 two price tiers, SKU KRAFT-5 and one variant. 2. Open Products.
- **Expected:** `₹42` and `2 tiers` on separate lines.
- **Actual:** The cells read `₹422 tiers`, `KRAFT-51 variant` and `Corrugated cartonsPhysical`.
- **Direction:** Show `small` as a block in the product table.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-14 The security suite stops at its first step, so its checks do not run

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `backend/growth/security-scenario.js:113`, `:145`, `:305`
- **Reproduce:** Run `bash growth/stack.sh 4870 'node --test backend/growth/security-scenario.js'` on commit `8e33c3c`.
- **Expected:** The suite passes, with its open findings as todo.
- **Actual:** It fails during setup: `Confirm the delivery first. Then you can rate the supplier.` Result: 1 test, 1 failed. A rating now needs a delivered order.
- **Direction:** Deliver the order before the rating. Then allow `order_history` as shared by both sides, and expect 409 for an expired quotation. A temporary copy with the first and third change gave 17 passed, 16 todo and 2 failed (one check and its parent). That check counts the shared history as foreign. The stranger saw no history row. Some todo tests also fail for another reason than their finding, for example `Check reason`. Check each reason.
- **Evidence:** `security-scenario`: 49 passed.

## QA-03 Refresh and Back lose an open request or order

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/procurement/Procurement.jsx:44`, `SupplierRequest.jsx:86`, `OrderList.jsx:9`, `growth/workspace/inbox/Inbox.jsx:10`
- **Reproduce:** 1. Open Requests. 2. Select Open on a request. 3. Refresh, or select Back in the browser.
- **Expected:** Refresh keeps the request. Back returns to the list.
- **Actual:** The address stays `#/requests`. Refresh shows the list. Back leaves the page.
- **Direction:** Write the open id into the address. The links `?request=`, `?order=` and `?thread=` already work. Only the request was run; the other files use the same pattern.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-05 A notice stays unread after it is opened

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/home.jsx:217-222`
- **Reproduce:** 1. Get one new quotation. 2. Open Notifications and select Open.
- **Expected:** The notice is read and the count goes down.
- **Actual:** The notice stays Unread and the badge stays 1. Only Mark all read changes it.
- **Direction:** Add a read command for one notice, and send it with Open.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-12 Mark all read on an older page leaves the newer notices unread

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/home.jsx:194-201`, `backend/growth/app.js:453`
- **Reproduce:** 1. Have 30 unread notices. 2. Select Next notifications. 3. Select Mark all read.
- **Expected:** All 30 are read.
- **Actual:** The page says `Marked as read`, but the 25 newest stay unread.
- **Direction:** Send the newest id of the business, not of the page.
- **Evidence:** `qa-scenario`. The test sends the number that the page gets.

## QA-04 A buyer has a public storefront

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `backend/growth/state.js:84`, view `directory` in `backend/growth/002.sql:37`
- **Reproduce:** Without an account, open `/app/#/discover?store=<id of a verified buyer>`. The ids are numbers in order.
- **Expected:** The page says that the supplier is not available.
- **Actual:** It shows the name and city of the buyer in the supplier layout. Anyone can list all buyers this way.
- **Direction:** Limit the store lookup to suppliers.
- **Evidence:** `qa-scenario`.

## QA-11 Campaign results accept a date before the campaign

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `backend/growth/advertising.js:120` (`ad_result`)
- **Reproduce:** Start a campaign today. As advertising staff, save results for 1990-01-01.
- **Expected:** The date must lie between the start and today.
- **Actual:** The result is saved and becomes part of the customer's report.
- **Direction:** Compare the day with `started`.
- **Evidence:** `qa-scenario`.

## QA-13 The journey editor drops unsaved work without a question

- **Severity:** Medium. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/engage/Journeys.jsx:13`
- **Reproduce:** 1. As staff, select New journey and enter a name. 2. Select Back to journeys.
- **Expected:** The page asks before it drops the text.
- **Actual:** The text is gone. There is no question.
- **Direction:** Ask with the dialog of the app when the draft has changes.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-07 A pending supplier does not read that the review is open

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/main.jsx:301`
- **Reproduce:** Sign in as a supplier with a pending review and open Discover.
- **Expected:** The same sentence that a buyer gets.
- **Actual:** Only the document form shows. The status is on Storefront.
- **Direction:** Show the sentence to both kinds of business.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-08 A failure shows a program error

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/main.jsx:80`, `growth/workspace/common.js:56-61`, `growth/workspace/ui.jsx:13`
- **Reproduce:** 1. Let the server answer 502 with an HTML page. 2. Select Publish storefront. Or open Orders without a network.
- **Expected:** `The service is not available. Try again in a minute.`
- **Actual:** Chromium: `Unexpected token '<' … is not valid JSON`. WebKit: `The string did not match the expected pattern.` Without a network, Orders shows `Failed to fetch`.
- **Direction:** Catch the parse error in `api`, and use `problem()` in `useCommand`.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-15 Reload does not repair a page that first opened without a network, in an older WebKit

- **Severity:** Low. **Status:** Open.
- **Where:** `growth/workspace/shell/PageBoundary.jsx:13`
- **Reproduce:** 1. Go offline. 2. Open Products for the first time. 3. Go online and select Reload.
- **Expected:** Products opens.
- **Actual:** WebKit build 2370 repeats `This page did not load.` It never asks for the file again (3 of 3 runs). Build 2413 works (3 of 3), and so do Chromium and Firefox. This is an engine difference that the product can avoid.
- **Direction:** Import the page file again with a new query after a failure. Check on real Safari first.
- **Evidence:** `qa-fixes-journey` todo in WebKit.

## QA-16 A request with a cancelled order stays under Ordered

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/procurement/Procurement.jsx:10` (status tabs)
- **Reproduce:** 1. Accept a quotation. 2. Cancel the order. 3. Open Requests.
- **Expected:** The request says that the order was cancelled.
- **Actual:** It is counted in `Ordered (1)`. The dashboard shows 0 orders.
- **Direction:** Show the order state in the list, or add it to the Cancelled tab.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-10 A long title breaks Advertising at 320 px

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/advertising.jsx:183`, `advertising.css:42`
- **Reproduce:** 1. Request a campaign for a product whose title is one word of 85 letters. 2. Open Advertising at 320 px.
- **Expected:** The title wraps.
- **Actual:** The page is 664 px wide.
- **Direction:** Set `min-width: 0` and `overflow-wrap: anywhere` on the text.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-20 The unread mark never shows at its conversation in Inbox

- **Severity:** Medium. **Status:** Open. The first report blamed long names. That was wrong, so the first fix did not help.
- **Where:** `growth/style.css:795-798` (`.badge` for the bell: `position: absolute; right: -2px`). It also applies to `growth/workspace/inbox/Inbox.jsx:27`, and `inbox.css` does not reset the position.
- **Reproduce:** Get one message from any business. Open Inbox at any width.
- **Expected:** The conversation shows a `1` beside the name.
- **Actual:** The mark sits outside the page, at its right edge. The conversation looks read, and the page is 2 px too wide at 320, 360 and 1440 px.
- **Direction:** Set `position: static` on `.inbox .badge`, or give the bell its own class.
- **Evidence:** `qa-fixes-journey` todo, all three browsers.

## QA-09 Every workspace page has the same document title

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/app/index.html:7`
- **Reproduce:** Open Orders, then Products.
- **Expected:** The title names the page (WCAG 2.4.2).
- **Actual:** It is always `CircumUniverse workspace`.
- **Direction:** Set `document.title` when the page changes.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-18 A duplicate gets a message that does not say what is wrong

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `backend/growth/app.js:658`, `growth/workspace/common.js:58`
- **Reproduce:** Register with a business name that exists. Or invite the same colleague twice, or invite your own address.
- **Expected:** `This business name is taken.` `This colleague already has an invitation.`
- **Actual:** `This record already exists.`, `This changed after you opened it…` and `Check the supplied fields`.
- **Direction:** Give each case an own sentence.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-19 The request limit is shown as a connection problem

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/main.jsx:232`
- **Reproduce:** Send more than 500 requests in one minute, then open a page.
- **Expected:** `Too many requests. Wait a minute.`
- **Actual:** `Could not refresh. Check your connection.`
- **Direction:** Show the answer of the server when there is one.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-21 MFA setup asks for a code that cannot exist yet

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/account.jsx:100-117`
- **Reproduce:** Open Account security without MFA.
- **Expected:** Only the password field.
- **Actual:** `Current authenticator code` and `Recovery code` show too.
- **Direction:** Show both only when MFA is on.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-22 Wrong plural

- **Severity:** Low. **Status:** Closed in `360ddf4`.
- **Where:** `growth/workspace/trade.jsx:113`, `advertising.jsx:89`, `:150`
- **Reproduce:** Open Leads with one inquiry.
- **Expected:** `1 inquiry`
- **Actual:** `1 inquiries on this page`
- **Direction:** Use the `count` helper.
- **Evidence:** `qa-fixes-journey`, all three browsers.

## QA-23 The Back button of the browser drops unsaved journey work without a question

- **Severity:** Medium. **Status:** Open.
- **Where:** `growth/main.jsx` (`popstate` calls `show`, and only `move` asks through `draft.leave`)
- **Reproduce:** 1. As staff, open Overview, then Journeys. 2. Select New journey and enter a name. 3. Select Back in the browser.
- **Expected:** The same question as for Back to journeys.
- **Actual:** Overview opens. The text is gone.
- **Direction:** Ask in the `popstate` handler too. When the person stays, put the address back.
- **Evidence:** `qa-fixes-journey` todo, all three browsers.

## QA-25 A live product can take a title that looks the same as a hidden one

- **Severity:** Medium. **Status:** Open. This is a gap in the fix of SEC-05.
- **Where:** `backend/growth/036.sql:43-54` (`plain_title`, `guard_held_title`)
- **Reproduce:** 1. A supplier has two live products. 2. Staff hide `Fake Bosch drill`. 3. The supplier renames the other product to the same title with a character that has no width (U+200B), or with a Cyrillic `а`.
- **Expected:** Staff check the product first, as for a new product.
- **Actual:** The product stays public and is found in search. A new product does wait for staff, but a rename does not.
- **Direction:** While a product of the business is hidden, hold a renamed product too. Also remove characters without width before the comparison.
- **Evidence:** `qa-scenario` todo, and own calls with both characters.

## QA-24 Inbox does not say why the text is gone after another account signed in

- **Severity:** Low. **Status:** Open. Nothing goes to the wrong business.
- **Where:** `growth/main.jsx` (`api`, header `X-Account`), `growth/workspace/inbox/Composer.jsx:19`
- **Reproduce:** 1. Open a conversation as buyer A and type a message. 2. Sign in as buyer B in another tab. 3. Select Send in the first tab, or wait for the refresh.
- **Expected:** `Another account is signed in in this browser now. Nothing was saved.`
- **Actual:** `Conversation unavailable`. The text is gone, and nothing names the other account.
- **Direction:** Show the sentence at page level when the header arrives, whichever part sent the command.
- **Evidence:** `qa-fixes-journey` todo, all three browsers.

## QA-26 A request for one piece says 1 units

- **Severity:** Low. **Status:** Open.
- **Where:** `growth/workspace/procurement/Procurement.jsx:19`, `SupplierRequest.jsx:58`
- **Reproduce:** Publish a request with quantity 1 and open Requests.
- **Expected:** `1 unit`
- **Actual:** `1 units`
- **Direction:** Use the `plural` helper.
- **Evidence:** Seen in Chromium.

## QA-27 Open on a notice waits for the server without a sign

- **Severity:** Low. **Status:** Open.
- **Where:** `growth/workspace/home.jsx:218`, `growth/workspace/shell/Shell.jsx:81` (`markRead(...).then(...)`)
- **Reproduce:** Delay `/v1/read_notifications` by 3 seconds. Select Open on a notice.
- **Expected:** The page opens at once.
- **Actual:** Nothing happens for 3.3 seconds.
- **Direction:** Open the page first, and mark the notice in the background.
- **Evidence:** Seen in Chromium.
