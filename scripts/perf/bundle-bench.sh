#!/bin/bash
# Times bundling the iPhone app. One line per run: label|project folder|cache folder|extra options
#   scripts/perf/bundle-bench.sh OUT.tsv 'label|dir|cache|options'...
set -uo pipefail
OUT="$1"; shift
[ -f "$OUT" ] || printf 'run\twall_s\tcpu_s\tload_at_start\tresult\n' > "$OUT"
for line in "$@"; do IFS='|' read -r label dir cache opts <<< "$line"
  mkdir -p "$cache"; load=$(sysctl -n vm.loadavg | awk '{print $2}'); log="$cache/$(echo "$label" | tr -c 'a-zA-Z0-9\n' _).log"
  (cd "$dir" && TMPDIR="$cache" EXPO_NO_TELEMETRY=1 CI=1 EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EXPO_PUBLIC_SUPABASE_ANON_KEY=bench /usr/bin/time -p npx expo export -p ios --output-dir "$cache/ios" $opts) > "$log" 2>&1
  awk -v n="$label" -v l="$load" '/Bundled/{t=$0; sub(/.*\(/,"",t); sub(/\).*/,"",t)} /\.hbc/{h=$NF} /^real /{w=$2} /^user /{u=$2} /^sys /{y=$2} END{printf "%s\t%.1f\t%.1f\t%s\t%s %s\n",n,w,u+y,l,t,h}' "$log" | tee -a "$OUT"
done
