# Execution waves

|Wave|Parallel work|Gate before the merge|
|---|---|---|
|1|Audit, critical payment fixes and serverless runtime. One agent did this in sequence|Full local regression|
|2|Catalog, admin, engagement, interface, journeys. Five agents and the orchestrator on billing|Scenario tests of the slice, then full regression after each merge|
|3|Procurement, inbox, advertising, storage, mobile home page, documents|Same|
|4|Independent QA and security review of the merged product|No open critical or high defect|
|5|Hosted preview, only after owner approval|Smoke tests on the real address|

Merge order in wave 2: catalog, admin, engagement, interface. The interface comes last because it moves shared page code. Migrations keep their reserved numbers, so this order does not change the schema result.

Five agents is the limit. Each one runs its own PostgreSQL server and browser, and more would slow all of them on this computer.
