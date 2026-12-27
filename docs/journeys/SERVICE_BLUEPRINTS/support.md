# Support

Goal: a customer reports a problem and gets an answer. State: **planned**. The product has no support page, address or ticket today. The website says so (`growth/site/Pages.jsx:272`), while Membership tells the owner to "Contact support" (`growth/main.jsx:1514`).

|Step|Customer action|Screen|Front stage|Back stage|Service|Database|Integration|Notification|Automation|Money effect|Failure and recovery|
|---|---|---|---|---|---|---|---|---|---|---|---|
|1|Opens Help|Help|Short answers and a form|None|Planned page|None|None|None|None|None|Page fails: a public address must exist too|
|2|Sends a ticket|Help|Ticket number|Links the ticket to an order, checkout or listing|`ticket_open`|Support tickets (027)|None|To support staff|None|None|Same form sent twice: one ticket|
|3|Waits|Help|Status and expected time|Staff take the oldest ticket|`support_queue`|Support tickets|None|None|Marks late tickets|None|Nobody takes it: it is shown as late|
|4|None|None|None|Staff read account, plan and status|`accounts_search`, `account_detail`|Organizations, members|None|None|Access is audited|None|No permission: ask a colleague who has it|
|5|None|None|None|Risky action needs a second person|`approval_request`, `approval_decide`|Approvals (027)|None|To the approver|None|Possible refund or plan change|Refused: tell the customer the reason|
|6|Reads the answer|Help, Notifications|Answer|None|`ticket_answer`|Support tickets|None|In-app|None|None|Notification kind needs a migration|
|7|Replies or closes|Help|Thread|None|`ticket_reply`|Support tickets|None|To support staff|Closes after silence|None|Problem returns: open the ticket again|

## Rules for the build

- Suspended, rejected and pending businesses must also reach Help. The registry shows it only to verified businesses (`growth/workspace/registry.js:23`).
- A person who cannot sign in needs a public way to ask for help. This covers a lost authenticator (G-08).
- Staff see no password, token, card data or private message.
- A stuck checkout (G-07) needs an operation that staff can run. A ticket alone does not solve it.
