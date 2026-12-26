# Growth local deployment

Run from the repository root in Bash or Zsh. Use synthetic data only. Development and disposable local or CI tests use development mode. Staging and production are blocked. The image rejects other modes and database names. Never point this demo at a shared cluster or expose it through a tunnel. The Compose database role owns the entire disposable cluster.

## First launch with Docker

Use a local Docker engine with BuildKit, current Compose v2 with --wait, OpenSSL and curl. Confirm port 4317 is free. Use a fresh project name for each independent demo. Keep the generated file private and reuse it for that project.

```sh
umask 077
export COMPOSE_PROJECT_NAME=paridhi-growth-demo1
export GROWTH_ENV="$HOME/.$COMPOSE_PROJECT_NAME.env"
(
  set -eC
  dbpass=$(openssl rand -hex 24)
  demo=$(openssl rand -hex 24)
  printf 'PGPASSWORD=%s\nDEMO_PASSWORD=%s\n' "$dbpass" "$demo" > "$GROWTH_ENV"
)
```

Stop on any error. For subsequent shells set the same project name and GROWTH_ENV above, then load the saved values and helper.

```sh
set -a
. "$GROWTH_ENV"
set +a
export NODE_ENV=development
dc() { docker compose -f growth/compose.yaml "$@"; }
```

Run the following once per fresh project. The database has no host port. Only the app publishes a loopback port.

```sh
dc build app
dc up -d --wait db
dc exec -T db psql -X -v ON_ERROR_STOP=1 -f backend/growth/001.sql
dc run --rm -T -e DEMO_PASSWORD app node backend/growth/seed.js
dc up -d --wait app
curl -fsS http://127.0.0.1:4317/health
```

Open http://127.0.0.1:4317 and use admin@example.test with the generated demo password. On a disposable instance run the following test, which creates records.

```sh
dc exec -T -e DEMO_PASSWORD app node --test backend/growth/flow.js
```

Stop with `dc stop`. Resume with `dc up -d --wait`. Keep the volume and original credentials. Rebuild the image after source changes.

## Native alternative

Use Node 24, npm and a dedicated local PostgreSQL 17 cluster listening on loopback. Have its administrator provision an empty database named growth owned by a login named growth with the generated PGPASSWORD. Use the same credential setup above. Check the connection identity and version before applying SQL. Stop any container using 4317 first.

```sh
export PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=growth PGUSER=growth
export HOST=127.0.0.1 NODE_ENV=development
node -v
psql -X -c 'select current_database(), current_user, inet_server_addr(), version()'
npm ci
(cd backend && npm ci)
npx vite build growth
test -s growth/dist/index.html
psql -X -v ON_ERROR_STOP=1 -f backend/growth/001.sql
NODE_ENV=development DEMO_PASSWORD="$DEMO_PASSWORD" node backend/growth/seed.js
NODE_ENV=development node backend/growth/server.js
```

In a second shell load the same credentials and run `curl -fsS http://127.0.0.1:4317/health` followed by `node --test backend/growth/flow.js` on disposable data. On restart run only the server with the same environment.

## Validation and cost

Growth CI builds both locked dependency trees and the frontend, starts PostgreSQL 17, migrates, seeds, checks health and runs the flow test. Trivy scans the checkout for high and critical dependency and secret findings. Inspect both jobs before using a revision. There is no publishing or remote deployment step.

Estimated additional hosting cost is $0/month assuming an existing workstation, eligible Docker licensing, local storage and CI within included minutes. Electricity, paid runner overages and offsite storage are excluded. No cloud resources are provisioned.
