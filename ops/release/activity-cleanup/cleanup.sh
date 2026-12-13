#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "$0")"
if ! docker exec -i notebook-for-new-db psql -X -q -w -v ON_ERROR_STOP=1 -U notebook -d notebook <cleanup.sql >/dev/null 2>&1; then
  echo 'Activity cleanup failed.' >&2
  exit 1
fi
echo 'Activity cleanup completed.'
