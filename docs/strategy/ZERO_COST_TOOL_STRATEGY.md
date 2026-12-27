# Tools within a ₹0 budget

Actual additional software cost of Phase 3 so far: ₹0.

|Need|Tool in use|Cost and limit|
|---|---|---|
|Interface|React, Vite, React Flow, Three.js|Free libraries|
|API and database|Node.js, Express, PostgreSQL 17|Free. Local PostgreSQL for all tests|
|Browser and accessibility tests|Playwright, axe-core, Lighthouse|Free|
|Unit and API tests|Node.js test runner|Built in|
|Image, dependency and secret scans|Trivy, `npm audit`|Free|
|Email tests|A local SMTP capture script|Free. No message leaves the computer|
|Diagrams|Mermaid in Markdown|Free|
|CI|GitHub Actions|Free minutes were used up on 25 October 2026. Local suites are the gate until minutes return|
|Hosting|Vercel Hobby|Personal and non-commercial use only|
|Hosted database|Existing Supabase project|Shared with the legacy application|

Tools that were considered and not added: k6 (the local benchmark script covers the pilot), Bruno (a Postman collection and OpenAPI file exist), Mailpit (the capture script is enough), OWASP ZAP and Ollama (both need a download that nobody approved), Driver.js (a checklist with links came first).

A new dependency needs a free license, active maintenance, and a reason why existing code cannot do the job. Record it in the pull request. Never start a trial that renews by itself.
