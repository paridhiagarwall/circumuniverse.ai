# NON FUNCTIONAL REQUIREMENTS

Proposed sandbox gates, no measured claims.

- NFR-01 · Every private handler checks active membership, role, ownership and transition. Run positive and foreign fixtures per operation. Zero foreign fields or unauthorized changes allowed.
- NFR-02 · Audit sensitive changes and denials with request ID and UTC timestamp. Inspect logs for secrets, raw proofs and contact details. Require zero matches.
- NFR-03 · Under 20 concurrent sessions for ten minutes with 1,000 listings, target p95 search below 800 ms and writes below 1.5 s, unexpected errors below 1%. Record environment and samples.
- NFR-04 · Complete J1–7 by keyboard with visible focus, labeled inputs and announced errors. Check 360px and desktop layouts for inaccessible actions.
- NFR-05 · Replay interrupted changes and restore disposable backup within one hour with ≤24h data loss. Reapply deletion ledger before reopening. Reconcile usage, approvals and audit counts.
