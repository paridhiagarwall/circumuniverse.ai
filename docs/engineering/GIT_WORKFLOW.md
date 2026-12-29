# Git workflow

`main` is the stable branch. `rebuild/growth` is the integration branch for Growth. Features branch from `rebuild/growth` and return to it with a merge commit.

1. Take a task from [the task list](../agent-team/TASK_DEPENDENCIES.md).
2. Create a branch when the work starts. For parallel work, use a worktree: `git worktree add -b feat/name ../circumuniverse-worktrees/name rebuild/growth`.
3. Commit each reviewable step. Keep the application working between commits.
4. Run the suites of the area, then the full regression.
5. Open a pull request into `rebuild/growth`. Someone other than the author reviews it.
6. Merge with a merge commit. Remove the worktree and the merged branch.

Nobody pushes, merges into `main` or deploys without owner approval. Nobody rewrites a shared branch. A push to a branch that Vercel or Render watches can deploy. Keep `[skip render]` in commit messages and `git.deploymentEnabled: false` in both `vercel.json` files until a release is approved.

## Branch names

|Prefix|Use|
|---|---|
|`feat/`|A user-visible capability|
|`fix/`|A defect|
|`security/`|A vulnerability or permission change|
|`perf/`, `refactor/`|The same behavior, faster or simpler|
|`test/`, `docs/`, `infra/`|Tests, documents, build and hosting|
|`release/`|A release candidate|

## Migrations

One person assigns numbers. Never edit a migration that is merged. Each file must be safe to run twice, because `migrate.sql` runs all of them. Test on a private database through `growth/stack.sh`. Never run a feature migration against a hosted database.

## Release

1. Merge `rebuild/growth` into a `release/` branch and run the full regression, CI and an independent security review.
2. Take a backup and rehearse the restore.
3. Get written owner approval for the exact commit, target and time.
4. Merge into `main`, deploy, run the smoke tests, and record the result in `RELEASE_READINESS.md`.
5. If a smoke test fails, follow [the rollback plan](../deployment/ROLLBACK_PLAN.md).
