#!/usr/bin/env bash
# Makes a throwaway local Postgres with the hub's real migrations and made-up people. Never touches Supabase.
#   tests/security/db.sh            all migrations
#   UPTO=0037 tests/security/db.sh  stop after that one (to see a test fail before its fix)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; mig="$here/../../supabase/migrations"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}"; PORT="${PGPORT:-54329}"; DIR="${PGDIR:-/tmp/hub-test-pg}"
as() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
if ! "$PGBIN/pg_isready" -q -h 127.0.0.1 -p "$PORT"; then
  rm -rf "$DIR"; mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
  as "$PGBIN/initdb -D $DIR -U postgres -A trust >/dev/null"
  as "$PGBIN/pg_ctl -D $DIR -o '-p $PORT -c listen_addresses=127.0.0.1 -k /tmp' -l $DIR/log -w start >/dev/null"
fi
export PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres; export PGOPTIONS='-c client_min_messages=warning'
psql -q -d postgres -c 'drop database if exists hub_test with (force)' -c 'create database hub_test'
psql -q -v ON_ERROR_STOP=1 -d hub_test -f "$here/stubs.sql"
for f in "$mig"/*.sql; do
  n="$(basename "$f")"; if [ -n "${UPTO:-}" ] && [[ "${n:0:4}" > "$UPTO" ]]; then break; fi
  sed -E '/create extension if not exists (pg_cron|pg_net)/d' "$f" | psql -q -v ON_ERROR_STOP=1 -d hub_test >/dev/null || { echo "failed in $n"; exit 1; }
done
psql -q -v ON_ERROR_STOP=1 -d hub_test -f "$here/people.sql" >/dev/null
echo "ready: postgres://postgres@127.0.0.1:$PORT/hub_test"
