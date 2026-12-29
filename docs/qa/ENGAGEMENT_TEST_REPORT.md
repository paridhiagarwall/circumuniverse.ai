# Engagement test report

All checks ran on this computer with synthetic companies. No message left the product: the engine writes notices in the workspace only.

|Area|What the test proves|
|---|---|
|Events|Trusted events come from saved records and count once. The browser may send only listed names and cannot imitate a trusted event|
|Segments|Each operator and group works. Injection attempts are values, not commands|
|Journey rules|Broken graphs, loops without a wait and unknown steps are refused|
|A full run|Event, delay, condition, message, follow-up and end|
|Contact limits|Exit rule, daily limit, quiet hours and the person's own preference stop a message|
|Two workers|A run or a message never happens twice|
|Failures|Retries wait longer each time, then stop. No partial message|
|Versions|A pause holds a run. A running journey keeps the version it started with|
|Analytics|Reports show measured values only|
|Permissions|Each staff role gets only its own actions|
|Old data|The scheduled job removes old events|

Proof: `backend/growth/engage-scenario.js` (API and database) and `growth/lifecycle-journey.mjs` (builder in the browser).

Not tested: email or other outside channels, a real scheduler, and more than two workers. The engine has no measured limit for a large number of companies.
