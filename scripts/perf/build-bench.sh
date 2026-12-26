#!/bin/bash
# Times the build steps on this computer, one at a time.
#   scripts/perf/build-bench.sh PROJECT_DIR OUT.tsv STEP...
# Steps: types types-again unit jest-cold jest-warm ios-cold ios-warm web-warm
# "cold" starts from an empty cache of its own under $BENCH_TMP; shared caches are never touched.
# Read cpu_s first: other programs change wall_s, but hardly change cpu_s.
set -uo pipefail
DIR="$1"; OUT="$2"; shift 2
export TMPDIR="${BENCH_TMP:?a new empty folder for caches}" EXPO_NO_TELEMETRY=1 CI=1 EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EXPO_PUBLIC_SUPABASE_ANON_KEY=bench
mkdir -p "$TMPDIR/out" "$TMPDIR/prof"; cd "$DIR"
[ -f "$OUT" ] || printf 'step\twall_s\tcpu_s\tpeak_mb\tload_at_start\tresult\n' > "$OUT"
step() { # name, command...
  local name="$1"; shift; local load; load=$(sysctl -n vm.loadavg | awk '{print $2}')
  /usr/bin/time -l "$@" > "$TMPDIR/out/$name.log" 2> "$TMPDIR/out/$name.err"; local rc=$?
  awk -v n="$name" -v rc=$rc -v l="$load" '/ real .* user .* sys/ {w=$1; c=$3+$5} /maximum resident/ {m=$1/1048576} END {printf "%s\t%.1f\t%.1f\t%.0f\t%s\t%s\n", n, w, c, m, l, (rc==0 ? "ok" : "exit " rc)}' "$TMPDIR/out/$name.err" | tee -a "$OUT"
}
for s in "$@"; do case "$s" in
  types) step "$s" npx tsc --noEmit ${TSC_ARGS:-} ;;
  types-again) step "$s" npx tsc --noEmit ${TSC_ARGS:-} ;;
  unit) step "$s" bash -c "node --experimental-strip-types --test 'lib/**/*.test.ts' supabase/functions/apple-token/apple.test.ts" ;;
  jest-cold|jest-warm) step "$s" npx jest --ci --cacheDirectory "$TMPDIR/jest" ${JEST_ARGS:-} ;;
  ios-cold|ios-warm) step "$s" npx expo export -p ios --output-dir "$TMPDIR/ios" ${EXPORT_ARGS:-} ;;
  web-warm) step "$s" npx expo export -p web --output-dir "$TMPDIR/web" ${EXPORT_ARGS:-} ;;
  *) echo "unknown step $s" >&2 ;;
esac; done
