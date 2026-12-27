# Team charter

One orchestrator plans, assigns, reviews and merges. Specialists work in their own Git worktree and branch. The definitions are in `.claude/agents/`. A role runs only when there is real work for it. The orchestrator takes the roles that have no separate definition.

## How a slice is built

A feature module has one owner and these files:

|Part|Location|Rule|
|---|---|---|
|Tables, row security, SQL functions|`backend/growth/0NN.sql`|Use only the reserved number. The file must be safe to run twice.|
|Commands|`backend/growth/<module>.js`|Export one object of `name: async (context) => result`. `POST /v1/<name>` calls it inside a transaction.|
|Pages|`growth/workspace/<module>.jsx`|Export `pages`, keyed by the names in `registry.js`.|
|Test|`backend/growth/<module>-scenario.js`|Uses `client-fixture.js`. Runs through `growth/stack.sh`.|

`context` holds `me, org, can, body, one, rows, event, check, allow, conflict, str, num, id`. Read `crm.js`, `024.sql` and `crm-scenario.js` first. They are the reference slice.

## Database rules

- `growth_runtime` handles requests. It has no BYPASSRLS. Every new table enables row security, revokes all from public, and gets the smallest grants.
- `tenant_id()`, `actor_role()`, `session_user_id()` and `staff_can('permission')` come from the session. Never trust an organization, role or member sent by the caller.
- A `security definer` function sets `search_path=pg_catalog,growth,pg_temp`, checks its caller, and revokes execute from public.
- `growth_worker` runs scheduled functions only.
- Numbers: 026 catalog, 027 administration, 028 engagement, 029 subscriptions, 030 procurement, 031 inbox, 032 advertising, 033 private files. Nobody edits an earlier migration.

## Interface rules

- A page receives `{ me, api, run, busy, move, plans, data }`. `api(name, body)` returns the result or throws. `run(name, body, null, message)` also shows the message and refreshes the shared state.
- Load data with `useCommand` and `Loaded` from `ui.jsx`. Show loading, empty and error states.
- Use labels for all fields, real buttons, visible focus, and no meaning by color alone. Pages work at 320 px and in dark mode.
- Text is short and plain. Never show invented numbers. Show an empty state when nothing was measured.

## Shared files

The orchestrator owns `app.js`, `migrate.sql`, `registry.js`, `package.json` and CI. An assignment names every exception. Report a needed change in the handoff instead of editing.

## Limits for every role

No push, pull request, deployment, hosted database, real payment, real message, advertising spend, paid service or credential. Synthetic data only. Do not read `.env` files. Do not stop processes that you did not start. Do not change another worktree.

## Done

The acceptance criteria work through the API and, for a page, in a browser. Denials are tested. Tests ran and the result is quoted. Each commit is one reviewable step in Conventional Commits form. The handoff lists files, commits, tests, limits and open points. The owner never approves their own slice.
