# Growth CI gates

**Production remains on hold.** The [workflow](../../.github/workflows/growth.yml) defines three checks for Growth changes on pull requests, pushes and manual runs. Require all three to pass on the same revision. Use disposable GitHub-hosted runners with no deployment credentials. The jobs use synthetic accounts, local mailboxes and simulated payments.

## Native tests

Node 24 installs the root and Growth runtime lockfiles separately, builds the UI and runs the Growth unit checks. Coverage must reach 90% lines and 80% branches across billing, identity and TOTP combined. These thresholds cover only those three modules.

PostgreSQL 17 uses a new private directory under `/tmp`, a Unix socket and no TCP listener. The job checks the data directory before creating the database. The bootstrap role migrates, seeds and runs the SQL isolation assertions. Only the test harness uses bootstrap access to expire synthetic records. The server runs as `growth_runtime` on loopback port 4327.

- `readiness.js` checks reset supersession and reuse, account privacy, session revocation and expiry, conflicting retries, expired requests and privileged login denial.
- `flow.js` checks authorization, concurrent operations and entitlements. Chromium runs accessibility smoke checks and the user journey after the login and MFA windows reset.
- The exit trap stops the app and database and removes the private test directory. The [restore drill](../../growth/restore-drill.sh) uses another private cluster, even if earlier tests fail after setup. It verifies the dump checksum, injects an index failure, checks transactional rollback, then restores and compares linked records, privileges, sequence behavior and the original snapshot.

## Container and browser

Compose uses a unique project per run and attempt, disables automatic env-file loading and publishes only the app on loopback port 4317. Use an isolated runner with that port free. Never run this job against an existing demo or the legacy Compose stack.

The job validates the Compose configuration, builds without cache and checks the final image offline for the node user, UI and server files, excluded env files and exit code 64 for invalid startup settings. It provisions the runtime password, seeds with the bootstrap account and verifies isolation before starting the app. The running image ID must match the build output. Health, API, coverage and Chromium checks use the same stack. The browser retrieves synthetic tokens from the app container. Cleanup removes the job's containers, network and volumes on shell exit.

## Source and image scans

Trivy scans the checkout in a separate job and the locally built app image in the container job. Both fail on HIGH or CRITICAL vulnerability or secret findings. The image scan still runs after a test failure if the build step passed and the job was not cancelled. Neither scan publishes an image.

## Evidence and limits

Local validation covered YAML parsing and shell syntax only. Docker, hosted jobs, browser tests, restore and Trivy results remain unverified for this workflow revision. Record the commit, run link, image ID, test counts, coverage, restore outcome and both scan results before sign-off. Keep credentials, mailbox files, browser traces and database dumps private. A green run still leaves the [release blockers](../../BLOCKERS.md) open.
