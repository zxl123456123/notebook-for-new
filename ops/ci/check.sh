#!/usr/bin/env bash
set -euo pipefail

# Run after npm ci and npm run build, with an empty, disposable PostgreSQL 17 database.
cd "$(dirname "$0")/../.."
: "${DATABASE_URL:?Set DATABASE_URL to a fresh notebook_ci_* database on loopback.}"
export PGCONNECT_TIMEOUT=5
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
database_name=$(node --input-type=module <<'JS'
import assert from 'node:assert/strict'
const url = new URL(process.env.DATABASE_URL)
assert.ok(['postgresql:', 'postgres:'].includes(url.protocol), 'Expected PostgreSQL URL')
assert.ok(['127.0.0.1', '[::1]'].includes(url.hostname), 'Expected numeric loopback database host')
assert.ok(!url.search && !url.hash, 'Unexpected database URL options')
assert.match(url.pathname, /^\/notebook_ci_[a-z0-9_]+$/, 'Expected disposable notebook_ci_* database')
console.log(url.pathname.slice(1))
JS
)
identity=$(psql -X -w --dbname="$DATABASE_URL" -tA -v ON_ERROR_STOP=1 -c "
  SELECT current_database(), current_setting('server_version_num')::int / 10000,
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname !~ '^pg_' AND n.nspname <> 'information_schema')")
if [[ "$identity" != "$database_name|17|0" ]]; then
  echo 'Expected an empty, disposable PostgreSQL 17 database.' >&2
  exit 1
fi

legacy_port=${CI_LEGACY_PORT:-38191}
published_port=${CI_PUBLISHED_PORT:-38192}
if [[ $legacy_port == "$published_port" ]]; then
  echo 'Use distinct loopback ports for the two processes.' >&2
  exit 1
fi
node --input-type=module - "$legacy_port" "$published_port" <<'JS'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'
for (const raw of process.argv.slice(2)) {
  const port = Number(raw)
  assert.ok(String(port) === raw && Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid test port')
  const server = createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  await new Promise(resolve => server.close(resolve))
}
JS

umask 077
scratch=$(mktemp -d "${TMPDIR:-/tmp}/notebook-ci.XXXXXXXX")
export PRIVATE_UPLOAD_DIR="$scratch/uploads"
mkdir "$PRIVATE_UPLOAD_DIR"
site_pid=
stop_site() {
  if [[ -n "$site_pid" ]]; then
    kill "$site_pid" 2>/dev/null || true
    local deadline=$((SECONDS + 10))
    while kill -0 "$site_pid" 2>/dev/null && (( SECONDS < deadline )); do sleep 0.2; done
    if kill -0 "$site_pid" 2>/dev/null; then kill -KILL "$site_pid" 2>/dev/null || true; fi
    wait "$site_pid" 2>/dev/null || true
    site_pid=
  fi
}
cleanup() {
  stop_site
  rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export GUIDES_ADMIN_EMAIL="ci-$(node -p 'crypto.randomUUID()')@example.invalid"
GUIDES_ADMIN_PASSWORD=$(node -p "crypto.randomBytes(24).toString('hex')")
PAYLOAD_SECRET=$(node -p "crypto.randomBytes(32).toString('hex')")
export PAYLOAD_SECRET GUIDES_ADMIN_PASSWORD
export RESEARCH_SHOWCASE_MODE=legacy NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
npm run payload -- migrate
npm run bootstrap:admin

start_site() {
  export RESEARCH_SHOWCASE_MODE="$1"
  export GUIDES_TEST_BASE_URL="http://127.0.0.1:$2"
  node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port "$2" &
  site_pid=$!
  local deadline=$((SECONDS + 90))
  while (( SECONDS < deadline )); do
    if ! kill -0 "$site_pid" 2>/dev/null; then
      echo "$1 site exited before it was ready" >&2
      return 1
    fi
    if curl --noproxy '*' --fail --silent --max-time 3 "$GUIDES_TEST_BASE_URL/" > /dev/null; then
      return 0
    fi
    sleep 1
  done
  echo "$1 site readiness exceeded 90 seconds" >&2
  return 1
}

start_site legacy "$legacy_port"
timeout --kill-after=10s 5m node --test --test-concurrency=1 tests/archive-profile.integration.mjs tests/guides.integration.mjs tests/library.integration.mjs
stop_site
start_site published "$published_port"
timeout --kill-after=10s 3m node --test tests/research-published.integration.mjs
