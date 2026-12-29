#!/bin/bash
# Times the whole Jest suite. One line per run: label|project folder|cache folder|extra jest options
#   scripts/perf/jest-bench.sh OUT.tsv 'label|dir|cache|options'...
set -uo pipefail
OUT="$1"; shift
[ -f "$OUT" ] || printf 'run\twall_s\tcpu_s\tload_at_start\tresult\n' > "$OUT"
for line in "$@"; do IFS='|' read -r label dir cache opts <<< "$line"
  mkdir -p "$cache"; load=$(sysctl -n vm.loadavg | awk '{print $2}'); log="$cache/$(echo "$label" | tr -c 'a-zA-Z0-9\n' _).log"
  (cd "$dir" && TMPDIR="$cache" /usr/bin/time -p npx jest --ci $opts) > "$log" 2>&1
  awk -v n="$label" -v l="$load" '/^Tests:/{t=$0; sub(/^Tests: */,"",t)} /^real /{w=$2} /^user /{u=$2} /^sys /{y=$2} END{printf "%s\t%.1f\t%.1f\t%s\t%s\n",n,w,u+y,l,t}' "$log" | tee -a "$OUT"
done
