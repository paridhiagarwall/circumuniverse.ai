#!/usr/bin/env bash
# Runs every local suite. Each one gets its own private database and server.
# Usage: bash growth/verify.sh [name filter]. JOBS sets how many suites run together (default 6). BASE_PORT sets the first port.
set -euo pipefail
cd "$(dirname "$0")/.."
filter=${1:-.}; logs=$(mktemp -d "${TMPDIR:-/tmp}/growth-verify.XXXXXXXX"); port=${BASE_PORT:-4500}
export VERIFY_LOGS=$logs
suites=(
  "unit|node --test growth/route-check.js growth/site/site-check.js backend/growth/*-check.js"
  "lint|npm run -s lint"
)
# A suite can start a second server on one of the nine ports above its own.
stack() { port=$((port + 10)); local name=$1 command=bash\ growth/stack.sh\ $port part; shift; for part in "$@"; do command+=" '$part'"; done; suites+=("$name|$command"); }
stack policies 'psql -Xq -v ON_ERROR_STOP=1 -f backend/growth/isolation.sql' 'psql -Xq -v ON_ERROR_STOP=1 -f backend/growth/auth-db-check.sql' 'node --test backend/growth/auth-concurrency.js'
stack readiness 'node --test backend/growth/readiness.js'
stack flow 'node --test backend/growth/flow.js'
stack accessibility 'node growth/accessibility.mjs'
stack website 'node growth/site-journey.mjs'
stack journey 'node growth/journey.mjs'
for file in backend/growth/*-scenario.js; do
  name=$(basename "$file" .js)
  # The provider and hosted drills below start these two with their own settings.
  # The engagement scenario runs its own jobs, so the background loop must stay off.
  case $name in provider-* | hosted-*) ;; engage-*) stack "$name" "node --test $file"; suites[${#suites[@]}-1]="$name|GROWTH_JOBS=0 ${suites[${#suites[@]}-1]#*|}" ;; *) stack "$name" "node --test $file" ;; esac
done
for file in growth/*-journey.mjs; do
  name=$(basename "$file" .mjs)
  # The provider drill runs these two against its own fixture server.
  case $name in site-journey | provider-journey | lifecycle-journey) ;; *) stack "$name" "node $file" ;; esac
done
for drill in hosted restore auth-upgrade provider; do suites+=("$drill-drill|bash growth/$drill-drill.sh"); done
run() {
  local name=${1%%|*} command=${1#*|} started=$SECONDS status=0
  bash -c "$command" > "$VERIFY_LOGS/$name.log" 2>&1 || status=$?
  if ((status)); then
    echo "FAIL $name ($((SECONDS - started)) s)"
    grep -E '^ *✖|^FAIL|ERROR:|Error' "$VERIFY_LOGS/$name.log" | head -10 || true
    # GitHub keeps no log files, so show the end of this one.
    tail -n 60 "$VERIFY_LOGS/$name.log" | cut -c1-400
    return 1
  fi
  echo "PASS $name ($((SECONDS - started)) s)"
}
export -f run
NODE_ENV=production npx vite build growth > "$logs/build.log" 2>&1 || { tail -20 "$logs/build.log"; exit 1; }
echo "PASS build"
status=0
printf '%s\0' "${suites[@]}" | grep -zE "$filter" | xargs -0 -P "${JOBS:-6}" -I{} bash -c 'run "$1"' _ {} || status=1
echo "Logs: $logs"
exit $status
