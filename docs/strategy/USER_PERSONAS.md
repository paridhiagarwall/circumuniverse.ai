# USER PERSONAS

Working profiles for recruitment. No interviews have been held. **Pains, motives and emotions in this file are research hypotheses.** Permissions are facts, read from the code at commit `d2765fb`.

## How to read the tables

- **Real permission** is the role that the system gives today. "No separate role today" means that the person signs in as another role.
- **Activation** is the first real result. **Retention driver** is the reason to come back.
- Journey ids refer to the [coverage matrix](../journeys/JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../journeys/GAPS.md).

## What the system knows today

|Role|Organization type|Can do|
|---|---|---|
|`owner`|Supplier|Everything for that supplier, including plan, team and campaign approval|
|`sales`|Supplier|Listings, inquiries, quotations, orders and the CRM. No plan, team or campaign|
|`buyer`|Buyer|Inquiries, requests, acceptance, ratings and saved suppliers. One member per organization|
|`admin`|Platform|Review, moderation, suspension, refund decisions and audit|
|`ads`|Platform|Campaign proposal, activation and completion|
|`finance`, `marketplace`, `verifier`, `support`, `success`, `engagement`, `analyst`, `security`, `auditor`|Platform|Permissions are stored (`backend/growth/025.sql:8-20`), but the current commands and pages do not use them (G-27)|

## Groups that behave the same today

- **Personas 1 to 7, 9 and 10 all sign in as `owner`.** They see the same pages. Only the listing category changes. A SaaS listing also shows a demo request.
- **Persona 8 signs in as `sales`.**
- **Personas 11 to 14 all sign in as `buyer`.** They see the same pages.
- **Persona 15 has no account of its own.** A buyer organization cannot add a member (G-25).
- **Persona 16 has no account.**
- One organization is a supplier or a buyer. A wholesaler that also buys needs two (G-25).

In the coverage matrix, "Supplier owner" covers personas 1 to 7, 9 and 10. "Procurement manager, factory buyer" covers 11 to 14. "Business owner" covers any owner.

## External personas: goals and work

|No.|Persona|Own goal|Business goal|Responsibilities|Jobs|Pains (hypotheses)|
|---|---|---|---|---|---|---|
|1|Manufacturer owner|Keep the plant busy|More orders at a good margin|Price, capacity, delivery date|Publish products, answer requests, revise prices|More products than time to list them. Calls about jobs that do not fit|
|2|Wholesaler owner|Move stock|Faster stock turn|Stock lines, bulk price|Keep many listings current|Prices change often. Editing one listing at a time is slow|
|3|Distributor owner|Cover a region|Repeat trade customers|Territory, sales staff|Give each inquiry to a person|Two people answer one customer. Nobody answers another|
|4|Software company owner|Find business buyers|License sales|Product, license terms|List software, handle demo requests|Marketplaces ask for shipping data that does not apply|
|5|SaaS founder|Get demo conversations|Recurring revenue|Product, sales, support|Answer demo requests with consent|Weak leads. No time for forms|
|6|Service business owner|Fill the calendar|Paid jobs|Scope, quality, price|Describe a service, quote each job|Buyers compare on price only|
|7|Digital product seller|Sell without delivery work|Low cost per sale|Files, license|List a product with its terms|No download or delivery step exists here|
|8|Sales representative|Reach the target|Won deals|Replies, quotations, follow-up|Work a list of deals and tasks|The same contact sends several needs. Notes sit in many places|
|9|Advertiser (supplier owner)|Get more good inquiries|A campaign that pays back|Budget, approval|Request, approve, read the result|Fears paying for poor inquiries. Budget changes after the proposal|
|10|Finance owner at a supplier|Predictable cost|Clean books|Plan, invoice, refund|Check the renewal date, ask for a refund|No invoice to download. Cancellation is not clear|
|11|Procurement manager|Buy at the right total on time|Lower delivered cost|Supplier choice, record|Send one request, compare totals|Prices leave out freight. Records are in email|
|12|Factory buyer|Keep production running|No stoppage|Exact size, date|Find a supplier for an exact need|A dispatch date is near. Answers miss the size or the date|
|13|Retailer|Buy stock for the shop|Margin on resale|Assortment, cash|Search, save and buy again|Minimum quantities are too high|
|14|Small business owner who buys|Solve the need quickly|Fair price|Everything|Ask two or three suppliers|No time to check suppliers|
|15|Purchase requester in a buyer company|Get what the team needs|Approved spend|The need itself|Ask, wait for approval|Not visible in the product, so uses email|
|16|Visitor who evaluates|Decide if this is worth an hour|A better source or channel|None yet|Read, search, compare|Cannot tell if suppliers are real. Does not want to register to look|

Exclude one-off consumer buyers from the pilot denominator.

## External personas: product use

|No.|Entry points|Real permission|Activation|Retention driver|Success metric|Failure scenario|Journeys|
|---|---|---|---|---|---|---|---|
|1|Solutions, Pricing, Join free|`owner`|First listing, then first quotation sent|New requests that fit|Quotations sent for each request seen|Never learns about a new request (G-10)|SUP-01, SUP-03|
|2|Pricing, Join free|`owner`|Ten live listings|Fast updates of many products|Listings updated in 30 days|Two listings on Free, types each by hand|SUP-01, SUP-07|
|3|Solutions, Join free|`owner`|First active sales member|Every deal has an owner|Deals with a next task|Revokes a person and blocks a buyer (G-01)|SUP-06, SUP-04|
|4|Solutions, Join free|`owner`|First demo request answered|Qualified demo requests|Demo requests answered in one day|Cannot price from the inquiry (G-11)|SUP-02|
|5|Solutions, Advertising|`owner`|First demo request answered|Qualified demo requests|Share of demos marked qualified|Leads page loses the stage (G-02)|SUP-02|
|6|Solutions, Join free|`owner`|First quotation accepted|Ratings and repeat jobs|Quotations accepted|No contact after the order (G-03)|SUP-03, BUY-05|
|7|Join free|`owner`|First listing|Inquiries|Inquiries for each listing|Order has no delivery step (G-20)|SUP-01|
|8|Invitation email|`sales`|First reply to an inquiry|A clear daily list|Inquiries answered in one day|Storefront is empty until the owner acts (G-34)|AUTH-07, SUP-02 to SUP-05|
|9|Advertising page|`owner`|First approved campaign|Cost per qualified lead|Qualified leads for each campaign|Cannot stop an active campaign (G-15)|ADS-01, ADS-02|
|10|Membership|No separate role today. Uses `owner`|First correct payment|Clear dates and records|Payments that match an invoice|Halted plan cannot be bought again (G-06)|BIL-01 to BIL-07|
|11|Explore the marketplace, Join free|`buyer`|First request with two quotations|Delivered totals in one place|Requests that become an order|No quotation arrives (G-10)|BUY-01, BUY-02|
|12|Search, Discover|`buyer`|First inquiry with a reply|Suppliers that answer on time|Time to the first reply|Cannot correct a wrong size in a request (G-21)|BUY-01 to BUY-03|
|13|Solutions, Discover|`buyer`|First saved supplier and inquiry|Buy again from saved suppliers|Repeat inquiries|A second need on one listing is refused (G-32)|BUY-01, BUY-04|
|14|Home page, Discover|`buyer`|First inquiry with a reply|Speed|Inquiries with a reply|Cannot reach the supplier after the order (G-03)|BUY-01, BUY-05|
|15|None|No separate role today. Has no account|First request shared with the manager|Visible approval|Orders with a recorded approval|Shares a password (G-25)|BUY-06|
|16|Home, search engine, advertisement|None. Signed out|Opens the marketplace|Useful search results|Visits that open the marketplace|No action on a listing (G-12)|ACQ-01 to ACQ-04|

## Internal personas: goals and work

|No.|Persona|Own goal|Business goal|Responsibilities|Jobs|Pains (hypotheses)|
|---|---|---|---|---|---|---|
|1|Platform owner|A safe and growing marketplace|Verified businesses that trade|Staff access, limits, launch decisions|Add staff, approve risky actions|Has every power and does every task|
|2|Business verification admin|Correct decisions|No false businesses|Review queue|Check a reference, approve or return|The queue mixes old and new. Evidence is one line|
|3|Marketplace operations manager|Honest listings|Buyers trust what they see|Moderation, supply gaps|Hide bad listings, find missing categories|Nobody reports a bad listing in the product|
|4|Finance admin|Records that agree|No wrong charge|Settlements, refunds, reviews|Match a refund with a request|Works in the product and at the provider|
|5|Advertising manager|Campaigns that work|Media income|Proposal, activation, report|Propose, activate, enter spend|Is not told when the owner approves|
|6|Support executive|Fast answers|Fewer lost customers|Tickets, stuck payments|Find the account, explain, fix|No ticket exists today|
|7|Customer success manager|Active customers|Retention|At-risk accounts|See who is quiet and call|No view of activity|
|8|Customer engagement manager|Useful messages|Return visits|Segments, journeys|Build, test and stop a journey|Fears a message to the wrong people|
|9|Business analyst|Numbers that people trust|Better decisions|Definitions, reports|Measure activation and retention|Website totals do not connect to orders|
|10|Security administrator|No misuse|Safe accounts|Suspension, access, incidents|Suspend, check the audit log|`denied` rows do not name the command|
|11|Auditor|Proof of who did what|Compliance|Read-only checks|Trace one decision|The log shows ids only|
|12|Platform operator|Services that run|No lost payment event|Workers, jobs, repairs|Inspect, retry, bind|Command line only. Some states have no fix|

## Internal personas: product use

|No.|Entry points|Real permission|Activation|Retention driver|Success metric|Failure scenario|Journeys|
|---|---|---|---|---|---|---|---|
|1|Sign in with a factor|`admin`|First business verified|All tasks in one place|Open risks without an owner|Loses the factor and the codes (G-08)|ADM-05, ADM-07, ADM-08|
|2|Review|Role `verifier` exists, but only `admin` can verify (G-27)|First decision|A short queue|Age of the oldest pending business|Gets 403 (G-27)|ONB-01, ADM-01|
|3|Discover, Review|Role `marketplace` exists, but only `admin` can hide|First moderation with a reason|Fewer bad listings|Appeals solved in two days|Hides the wrong listing and cannot undo it (G-13)|ADM-02, ADM-03|
|4|Review|Role `finance` exists, but only `admin` can decide|First refund decided|Records that agree|Refunds open for more than two days|Request and refund are not linked (G-19)|BIL-04, ADM-09|
|5|Campaigns|`ads`|First campaign active|Campaigns that repeat|Days from request to proposal|Cannot decline a request (G-15)|ADS-01, ADS-02|
|6|Support desk (planned)|Role `support` exists. No page uses it|First ticket answered|A short queue|Tickets answered in one day|Checkout cannot be released (G-07)|ADM-06, BIL-05|
|7|Customers (planned)|Role `success` exists. No page uses it|First quiet customer contacted|Accounts that recover|Quiet accounts that act again|No activity data|ENG-04|
|8|Journeys (planned)|Role `engagement` exists. It can write but not publish|First journey tested|Journeys that reach the goal|Runs that reach the goal|No page or table exists yet|ENG-02, ENG-03|
|9|Analytics (planned)|Role `analyst` exists. No page uses it|First agreed report|Stable definitions|Metrics with a definition|Real subscriptions are not counted (G-46)|ENG-04, ADM-08|
|10|Audit, Review|Role `security` exists, but only `admin` can suspend and read Audit|First suspension with a reason|Quick answers|Time from alert to suspension|Role can sign in without a factor (G-05)|ADM-03, ADM-04|
|11|Audit|Role `auditor` exists, but only `admin` can read Audit|First question answered|Complete records|Questions answered from the log|Command is missing from `denied` (G-39)|ADM-04|
|12|Terminal|No product role. Uses the database login `growth_payments` and a named operator|First event repaired|Few repairs|Failed events solved in one day|Uncertain checkout has no release (G-07)|ADM-09, BIL-05|

No command creates a staff account today. The seed script creates `admin` and `ads`. The other roles become usable with `staff_invite`.

## Evidence to request in interviews

|Actor|Evidence|
|---|---|
|Procurement manager, factory buyer|Last comparison sheet and the reason for a rejection|
|Manufacturer|Current price list and the last missed inquiry|
|Sales representative|How a contact and an opportunity are kept apart|
|SaaS founder|Demo handoff and consent process|
|Finance owner|Last decision to cancel a software plan|
|Advertiser|Who approved the last version of a budget|
|Verification and security staff|A redacted appeal and an incident workflow|

Recruit hands-on buyers with repeat purchases and sellers who can quote locally.
