# Backend dependency review · 2026-12-26

The full npm audit fell from 10 to 5 moderate package findings. The final production audit reports 2 moderate findings. Counts include dependent packages. Both final audits exited 1. Release review remains open.

## Changes and checks

- Updated @sentry/node from 11.0.0 to 11.29.0 within the declared range. Its graph now uses glob 14.0.9 and minimatch 11.0.27.
- Replaced nodemon with Node's built-in watch mode to remove the remaining minimatch 10 path. The dev command now watches the entry point and imported files. Changes to unrelated files may require manual restart. A disposable server.js restarted on edit outside the restricted watcher environment. The restricted run hit EMFILE.
- In an empty temporary directory with only the backend manifests, Node 26.7.0 and npm 11.19.0, `npm ci --ignore-scripts --no-audit --no-fund --prefer-offline` installed 292 packages. `npm ls --all` passed. A disposable Vitest test importing Sentry and checking its init export passed 1/1. Ran `npm audit` and `npm audit --omit=dev`. No force, overrides or version decreases at retained lock paths. Lifecycle scripts, integration and legacy regression were outside this check.

## Remaining findings

- **Production** — Sequelize 6.37.8 requires uuid ^8.3.2. [GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq) requires 11.1.1 or later. Installed Sequelize imports found in lib use v1 and v4, while the advisory concerns buffered v3/v5/v6 calls. This review does not establish non-exposure. Await a compatible Sequelize release or evaluate a separately tested migration. npm proposed Sequelize 3.30.0, a breaking downgrade. npm also warned that uuid 8.3.2 and dottie 2.0.7 are deprecated.
- **Development** — @vitest/mocker 5.0.2 affects Vitest and coverage-v8 ([mock registration](https://github.com/advisories/GHSA-qxg6-89mg-rqv8), [Windows redirect](https://github.com/advisories/GHSA-xp26-3454-mjgp)). Keep test endpoints private. All published stable Vitest versions checked from 5.0.3 through 5.1.2 pin why-is-node-running 3.2.1 below locked 3.2.2. A separate 5.1.2 candidate with matching coverage passed a fixture and reduced the full audit to 2, but was excluded to avoid that downgrade. Recheck the pin on subsequent releases.
