#!/bin/bash
# The made-up club, all on this computer: a throwaway database, a stand-in for
# Supabase, the website, and the app in a browser. Starts fresh every time.
#   scripts/clubs-demo.sh        website on http://localhost:3055/clubs
#   scripts/clubs-demo.sh app    the app too, on http://localhost:43127/social
# Ctrl-C stops everything it started. Nothing here reaches the real Apex.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${TMPDIR:-/tmp}/apex-clubs-demo"; mkdir -p "$OUT"
PGBIN="${PGBIN:-/opt/miniconda3-pbe/envs/apex-pg/bin}"; WORK="${PGWORK:-${TMPDIR:-/tmp}/apex-pg-tests}"
export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=local CLUBS_ENABLED=1 NEXT_TELEMETRY_DISABLED=1
export EXPO_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY=local EXPO_NO_TELEMETRY=1 CI=1

ports=(54399 3055); [ "${1:-}" = app ] && ports+=(43127)
for p in "${ports[@]}"; do
  if lsof -ti "tcp:$p" -s tcp:listen >/dev/null; then echo "Something is already using port $p. Stop it first."; exit 1; fi
done
pids=(); had_db=1
"$PGBIN/pg_ctl" -D "$WORK/data" status >/dev/null 2>&1 || had_db=0
stop() {
  trap - EXIT INT TERM
  for p in "${pids[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done
  [ "$had_db" = 1 ] || "$PGBIN/pg_ctl" -D "$WORK/data" -m fast stop >/dev/null 2>&1 || true
  echo; echo "Stopped."
}
trap stop EXIT; trap 'exit 0' INT TERM
step() { echo "$1"; shift; "$@" > "$OUT/log" 2>&1 || { tail -30 "$OUT/log"; exit 1; }; }

step "Making the club…" env KEEP=1 supabase/tests/run.sh dev_seed.sql
node supabase/tests/dev-server.mjs > "$OUT/api.log" 2>&1 & pids+=($!)
step "Building the website…" bash -c 'cd site && node node_modules/next/dist/bin/next build'
(cd site && exec node node_modules/next/dist/bin/next start -H localhost -p 3055) > "$OUT/site.log" 2>&1 & pids+=($!)
if [ "${1:-}" = app ]; then
  # Its own cache. The bundler keeps the server's address in its cache, so sharing
  # one would put this demo's address in a real build, or the real one in here.
  mkdir -p "$OUT/cache"
  step "Building the app for the browser…" env TMPDIR="$OUT/cache" NODE_OPTIONS=--max-old-space-size=3500 npx expo export --platform web --output-dir "$OUT/app" --max-workers 2
  grep -rq "localhost:54399" "$OUT/app" && ! grep -rqE "https://[a-z0-9]{20}\.supabase\.co[\"'\`]" "$OUT/app" || { echo "The app wasn't built for this demo's server. Stopping."; exit 1; }
  node site/e2e/serve-app.mjs "$OUT/app" 43127 > "$OUT/app.log" 2>&1 & pids+=($!)
fi
cat <<'TXT'

Ready.
  Website   http://localhost:3055/clubs
  App       http://localhost:43127/social   (only with "app")
Sign in with member@demo.test, leader@demo.test, admin@demo.test or owner@demo.test.
No email is sent. The code is at http://localhost:54399/dev/code?email=member@demo.test
What to look at: docs/clubs/DEMO.md. Ctrl-C stops it.
TXT
wait
