# Commits and pull requests

Use Conventional Commits: `type(area): what changes`. Types are feat, fix, security, perf, refactor, test, docs, build, ci and chore. Say why in the body when the reason is not obvious.

One commit holds one logical change that can be reviewed and reverted alone. Most are 20 to 300 lines. A migration with its commands can be larger, because half of it does not work. Do not split a change to raise the count, make empty commits, or change dates.

Work done with an AI agent carries its `Co-Authored-By` line.

## Pull requests

Use [the template](../../.github/PULL_REQUEST_TEMPLATE.md). Quote real test results. State what was not tested. The author does not approve the change. A review by an agent is recorded as an agent review, never as a person.

Do not merge a failing check. When GitHub Actions cannot run, say so, attach the local results and leave the decision to the owner.
