#!/bin/bash
# Replays every migration on a throwaway local Postgres, then runs the tests
# in this folder. Nothing here talks to Supabase.
#
#   PGBIN=/path/to/postgres/bin supabase/tests/run.sh [test name]
#
# Needs PostGIS. On Akash's Mac: PGBIN=/opt/miniconda3-pbe/envs/apex-pg/bin
set -euo pipefail
cd "$(dirname "$0")"
PGBIN="${PGBIN:-/opt/miniconda3-pbe/envs/apex-pg/bin}"
WORK="${PGWORK:-${TMPDIR:-/tmp}/apex-pg-tests}"
export PGHOST="$WORK/sock" PGPORT=54332 PGUSER=postgres PGOPTIONS='-c client_min_messages=warning'
mkdir -p "$PGHOST"
if [ ! -d "$WORK/data" ]; then
  "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust -E UTF8 --locale=en_US.UTF-8 --locale-provider=icu --icu-locale=en-US >/dev/null
fi
if ! "$PGBIN/pg_ctl" -D "$WORK/data" status >/dev/null 2>&1; then
  "$PGBIN/pg_ctl" -D "$WORK/data" -l "$WORK/log" -w -o "-c listen_addresses='' -k $PGHOST -p $PGPORT -c fsync=off" start >/dev/null
  # Left running if it already was, or for the dev server (KEEP=1).
  [ -n "${KEEP:-}" ] || trap '"$PGBIN/pg_ctl" -D "$WORK/data" -m fast stop >/dev/null' EXIT
fi
psql() { "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 "$@"; }

# The live schema before Clubs changes slowly, so it's kept as a template.
STAMP=$(cat stubs.sql ../migrations/0[0-5]*.sql ../migrations/06[0-5]*.sql | shasum | cut -c1-12)
BASE="apex_base_$STAMP"
if ! psql -d postgres -Atc "select 1 from pg_database where datname='$BASE'" | grep -q 1; then
  psql -d postgres -c "drop database if exists ${BASE}_new" -c "create database ${BASE}_new"
  psql -d "${BASE}_new" -f stubs.sql
  for f in ../migrations/0[0-5]*.sql ../migrations/06[0-5]*.sql; do
    # 053 downloads park outlines with the http extension; tests don't need them.
    sed '/^create extension if not exists http/,/^drop extension http;/d' "$f" | psql -d "${BASE}_new" -f - >/dev/null || { echo "failed: $f"; psql -d postgres -c "drop database ${BASE}_new"; exit 1; }
  done
  psql -d postgres -c "alter database ${BASE}_new rename to $BASE"
fi

fail=0
for t in ${1:-*_test.sql}; do
  name="${t%.sql}"
  psql -d postgres -c "drop database if exists t_$name" -c "create database t_$name template $BASE"
  for f in $(ls ../migrations/*.sql | sort | awk -F/ '$NF >= "066"'); do psql -d "t_$name" -f "$f" >/dev/null; done
  # A migration must be safe to run twice.
  for f in $(ls ../migrations/*.sql | sort | awk -F/ '$NF >= "066"'); do psql -d "t_$name" -f "$f" >/dev/null; done
  if psql -d "t_$name" -f helpers.sql -f "$name.sql"; then echo "ok   $name"; else echo "FAIL $name"; fail=1; fi
done
exit $fail
