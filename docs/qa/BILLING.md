# Sandbox billing

Apply 003.sql after 001 and 002 on a fresh synthetic database. Call the named
billing export from the billing action inside the existing transaction with
the organization locked, effective me.plan loaded and transaction-local
growth.org and growth.role set. Return its result and roll back on any error.
Only verified supplier owners can settle. Pass the action body without transport
metadata. The only optional fields are boolean simulateFailure, boolean refund
and currency ("INR"). Client outcome, amount and signature are rejected.

## Flow and history fixtures

Use the first row alone for a successful history purchase. For a failure first,
send that row with simulateFailure true, then purchase at revision 1 and shift
subsequent revisions accordingly.

| JSON body | Expected result |
| --- | --- |
| `{"plan":"Pro","revision":0}` | paid, Pro for one month |
| `{"plan":"Pro","revision":1}` | paid, extend existing expiry by one month |
| `{"plan":"Scale","revision":2,"simulateFailure":true}` | failed, retain Pro and expiry |
| `{"plan":"Pro","revision":3,"refund":true}` | refunded, reverse payment at revision 1 and return to Free |
| `{"plan":"Scale","revision":4}` | paid, Scale for one month |
| `{"plan":"Free","revision":5}` | cancelled, Free immediately, no credit |

A plan change starts a new month immediately. A refund reverses only the
latest successful active charge and ends access even if prepaid time remains.
Failed attempts record the attempted price but collect nothing.
No proration, partial refunds, automatic renewals or dunning.

Success returns `{ok:true,id,outcome,revision,replayed}`. The revision is the
version immediately after that attempt. A replay returns the historical result
with replayed true, so refresh state for the current version. The key is
organization plus starting revision. Identical concurrent requests should
produce one payment, receipt and event. Changed intent at a used revision,
future revisions, double refunds at a new revision and cancelling Free return
409. Test invalid fields for 400 and sales, buyer and unverified actors for 403.

## Evidence and remaining integration checks

`node backend/growth/billing-check.js` passed offline with disposable fixtures.
It exercises the handler and real signatures with simulated SQL and rollback.
PostgreSQL, concurrency and HTTP integration remain unverified here.

In an isolated integration transaction verify that growth_runtime can only
select and insert its own owner receipts. Check denial of cross-tenant inserts
and updates. Inject an event failure and confirm all writes roll back.
Call `await reconcileBilling(rows, me.org)` under the owner context after the
six rows above. Expect count 6 and net 5498 INR. Reconciliation checks receipt
signatures, payment fields, sequence and organization revision. It reports
discrepancies by throwing and never repairs records. Unsigned pre-migration
payments cannot be reconciled or refunded through this simulator.

The simulator signs internally with an ephemeral Ed25519 key and verifies
against the process key before settlement. Stored public keys support later
consistency checks across restarts. A party able to replace both key and
receipt could forge history. There is no external provider, trusted key
registry, bank reconciliation or live webhook. Production remains blocked
pending independent provider verification, operational controls and approval.
