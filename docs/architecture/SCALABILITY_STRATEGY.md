# SCALABILITY STRATEGY

[Measured checks](../qa/RESULTS.md) cover local search only. A window rank replaces a correlated per-row listing count. Query growth remains sensitive to sorting, wildcard scans and private arrays without paging. Instrument query plans and response sizes. Test indexed text search and keyset navigation before caches. Never share private responses in a public cache.

Next run isolated tests for concurrent quote acceptance, lead spikes and renewal collisions. Model burst imports with per-tenant capacity and reporting aggregates without live spend. Add shared throttling before adding processes. Single-instance limits, same-process event handling and one primary database preclude availability guarantees.
