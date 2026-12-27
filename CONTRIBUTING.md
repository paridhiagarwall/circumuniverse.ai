# Contributing

Read [AGENTS.md](AGENTS.md), then [the Git workflow](docs/engineering/GIT_WORKFLOW.md) and [the commit guide](docs/engineering/COMMIT_GUIDELINES.md). Growth is in `growth/` and `backend/growth/`. The older application in `src/` and `backend/` is kept and is not deployed.

Start a local copy with `bash growth/local.sh`. It creates a private PostgreSQL database with synthetic data. Run one suite on its own database with `bash growth/stack.sh 4390 'node --test backend/growth/flow.js'`.

Never commit credentials, real customer data or `.env` files. Report a vulnerability to the repository owner in private, not in a public issue.
