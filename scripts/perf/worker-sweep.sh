#!/bin/bash
# How many workers bundle the iPhone app fastest from an empty cache on this computer?
#   scripts/perf/worker-sweep.sh PROJECT_DIR OUT.tsv SCRATCH_DIR COUNT...
set -uo pipefail
DIR="$1"; OUT="$2"; SCRATCH="$3"; shift 3; cd "$DIR"
export EXPO_NO_TELEMETRY=1 CI=1 EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EXPO_PUBLIC_SUPABASE_ANON_KEY=bench
[ -f "$OUT" ] || printf 'workers\twall_s\tcpu_s\tswap_used_mb\tload_at_start\tresult\n' > "$OUT"
for n in "$@"; do
  export TMPDIR; TMPDIR=$(mktemp -d "$SCRATCH/sweep-$n-XXXX"); load=$(sysctl -n vm.loadavg | awk '{print $2}')
  /usr/bin/time -p npx expo export -p ios --max-workers "$n" --output-dir "$TMPDIR/ios" > "$TMPDIR/log" 2> "$TMPDIR/err"; rc=$?
  swap=$(sysctl -n vm.swapusage | sed -E 's/.*used = ([0-9.]+)M.*/\1/')
  awk -v n="$n" -v rc=$rc -v l="$load" -v s="$swap" '/^real/{w=$2} /^user/{u=$2} /^sys/{y=$2} END{printf "%s\t%.1f\t%.1f\t%s\t%s\t%s\n",n,w,u+y,s,l,(rc==0 ? "ok" : "failed")}' "$TMPDIR/err" | tee -a "$OUT"
done
