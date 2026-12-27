# Growth on Vercel

Status: prepared and tested locally in the same shape. No Vercel build or deployment was run.

```mermaid
flowchart LR
 B[Browser] -->|pages, scripts, images| S[Static files in growth/dist]
 B -->|/v1, /images| F[One function: growth/api/index.js]
 R[Razorpay] -->|/webhooks, raw body| F
 C[Scheduler, bearer secret] -->|/jobs/run| F
 F -->|transaction pooler, five roles| D[(PostgreSQL, growth schema)]
```

- The Growth project uses `growth` as its root directory. The root `vercel.json` belongs to the legacy application. Both turn off deployment from Git.
- Express runs as one function. Vercel serves the static files, so the security headers are set in `growth/vercel.json` and in Express. Keep both the same.
- `NODEJS_HELPERS=0` keeps the raw webhook body, which the signature check needs.
- Limits on requests and sign-in attempts live in PostgreSQL, because each function instance has its own memory.
- Jobs run in small batches inside the function time limit. Each run is recorded, and two runs at once cannot take the same work.
- The server refuses to start with a missing secret, with demo accounts outside local mode, or in production mode.

`growth/hosted-drill.sh` starts two instances over one database and checks 120 mixed-tenant requests, repeated requests, overlapping jobs and the shared sign-in limit.

The account is on the Hobby plan, which allows personal and non-commercial use. A preview must say that it is a test, use synthetic data, and keep payments off. A commercial launch needs the Pro plan.
