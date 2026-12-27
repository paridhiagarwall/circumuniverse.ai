# Skill use in Phase 3

Checked on 27 December 2026. Install counts come from `npx skills@latest find`. Stars, forks and dates come from the GitHub API. A count shows popularity, not quality or safety.

## Used

|Skill|Where|What it changed|
|---|---|---|
|`frontend-design` (Anthropic plugin, installed earlier)|Workspace shell, CRM pages|One brand type system for the website and the workspace, quiet surfaces, one accent|
|`dataviz` (built in)|Dashboard and pipeline|Labels and numbers beside each color, checked in light and dark|
|`supabase-postgres-best-practices`, read and not installed|`tuning.sql`|Session functions in row policies now run once per statement. Read keys got indexes. Catalog search at 10,000 listings went from about 500 ms to about 42 ms on this computer|

The third item needed no installation. The reference files `security-rls-performance` and `schema-foreign-key-indexes` were read from the official repository and applied by hand.

## Discovered and not installed

|Skill|Installs|Repository facts|Decision|
|---|---|---|---|
|`supabase/agent-skills@supabase`|400K|3,301 stars, 315 forks, MIT, pushed 17 December 2026|Useful when a hosted project is approved. No hosted work is approved now|
|`supabase/agent-skills@supabase-postgres-best-practices`|532.2K|Same repository|Read and applied. No installation needed|
|`vercel-labs/agent-skills@deploy-to-vercel`|240.3K|36,428 stars, 3,214 forks, no license file reported by the API, pushed 11 December 2026|Not needed until a preview is approved|
|`cloudflare/security-audit-skill@security-audit`|160.7K|Not checked further|A separate agent did the security review with a written scope|
|User-journey skills|605 at most|Low adoption|The journey work used the brief and the code|

Several results had names that copy well-known skills from unknown accounts. None of them was opened.

No skill script was executed. The earlier inventory is in [SKILL_INVENTORY.md](SKILL_INVENTORY.md).
