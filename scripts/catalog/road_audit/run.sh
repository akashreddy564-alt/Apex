#!/bin/bash
# One state at a time: download, compare, delete. Rerun resumes. Run it in a
# folder outside the repo that holds compare.py, venv/ and trails/<ST>.json.
cd "$(dirname "$0")"
for p in north-carolina:NC tennessee:TN alabama:AL south-carolina:SC florida:FL colorado:CO california:CA washington:WA oregon:OR utah:UT arizona:AZ new-york:NY virginia:VA pennsylvania:PA texas:TX new-mexico:NM nevada:NV idaho:ID montana:MT wyoming:WY new-hampshire:NH vermont:VT maine:ME massachusetts:MA connecticut:CT rhode-island:RI new-jersey:NJ maryland:MD delaware:DE district-of-columbia:DC west-virginia:WV kentucky:KY ohio:OH michigan:MI indiana:IN illinois:IL wisconsin:WI minnesota:MN iowa:IA missouri:MO arkansas:AR louisiana:LA mississippi:MS oklahoma:OK kansas:KS nebraska:NE south-dakota:SD north-dakota:ND alaska:AK hawaii:HI; do
  r=${p%%:*}; c=${p##*:}
  [ -s out/$c.ndjson ] && continue
  free=$(df -m /System/Volumes/Data | awk 'END{print $4}'); [ "$free" -lt 4500 ] && { echo "STOP low disk $free MB"; exit 1; }
  curl -fsSL --retry 8 --retry-all-errors --retry-delay 15 --speed-limit 50000 --speed-time 120 -o pbf/$r.pbf https://download.geofabrik.de/north-america/us/$r-latest.osm.pbf || { echo "$c DOWNLOAD FAILED"; rm -f pbf/$r.pbf; continue; }
  mv pbf/$r.pbf pbf/$r.osm.pbf
  if nice -n 15 venv/bin/python -I compare.py pbf/$r.osm.pbf trails/$c.json out/$c.part > log.$c 2>&1; then mv out/$c.part out/$c.ndjson; echo "$c ok $(tail -1 log.$c)"; else echo "$c FAILED $(tail -1 log.$c)"; fi
  rm -f pbf/$r.osm.pbf nodes.idx
done
echo ALL DONE
