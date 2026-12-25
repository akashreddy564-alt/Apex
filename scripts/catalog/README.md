# Trail catalog scripts

Two pipelines, both from our own copy of OpenStreetMap data (Geofabrik extracts). Nothing here calls an OpenStreetMap server. Trail lines are © OpenStreetMap contributors (ODbL), and the app shows that credit wherever catalog data appears.

## Curated (23 trails, bundled in the app)

`fetch-extract.sh` → `extract_network.py` → `build.ts`. Each trail in `trails.json` lists a trailhead and the points it passes through; the build routes between them on the path network and writes `data/catalogTrails.json` plus `supabase/seed/catalog_trails.sql`.

## Bulk (every named trail in a state, on the server)

Needs Python with `osmium`, `numpy`, `Pillow` and `psycopg[binary]`:

```sh
python3 -m venv .venv && .venv/bin/pip install osmium numpy pillow "psycopg[binary]"
```

1. **Extract.** One state at a time, deleting each extract after use:

   ```sh
   PYTHON=.venv/bin/python scripts/catalog/bulk-all.sh /tmp/apex-bulk georgia:GA california:CA
   ```

   Writes `/tmp/apex-bulk/GA.ndjson` and so on. A state that already has its file is skipped, so a rerun resumes.

   What counts as a trail:
   - a named `route=hiking|foot|walking` relation, 0.5–80 km;
   - connected footpaths that share a name (`highway=path|footway|bridleway|cycleway|steps`, not sidewalks or roads), 1–80 km;
   - a named park or nature reserve whose unnamed paths add up to 1.5 km or more, when no named trail starts inside it. The trail takes the park's name.

   Each one becomes a single line (the longest walk through its pieces) that starts at its lower end. Repeats of a name within 3 km are merged into the longest. Elevation comes from AWS Terrain Tiles (USGS 3DEP in the US): a profile of up to 80 samples, climb with a 3 m dead band, and the peak. The region is the nearest town plus the state code.

2. **Load.** Set the database connection string in your own shell (Supabase dashboard → Connect → direct or session pooler). Never paste it into a file or a chat:

   ```sh
   export APEX_DB_URL='postgresql://...'
   .venv/bin/python scripts/catalog/load_catalog.py /tmp/apex-bulk
   ```

   Rows upsert by a stable id (`uuid5` of state and OSM ref), so loading again updates in place. Afterwards it removes bulk rows that repeat a curated trail and prints counts per state.

Migration `023` must be applied first (search, nearby and by-id functions, the `state` column and indexes).

## Road audit (which trails are really roads)

A named footpath in OpenStreetMap can be the sidewalk of a road ("McGinnis Ferry Road Trail"). `bulk_extract.py` drops names that say so; the audit catches the rest by measuring every trail against the roads around it. Files are in `road_audit/`:

1. `run.sh` downloads one state at a time, and `compare.py` writes what share of each trail is on a road, beside one, and beside a road of the same name.
2. `classify.py` gives a verdict: `road` (never listed) or `roadside` (a real path along a road, listed last). It prints samples of every rule; read them before loading. Hand-picked trails are never marked, and well-known trails are never pushed down. `list.py` writes the migration; read any well-known trail it hides by hand.
3. The verdicts live in `apex_private.trail_audit` (migrations 063 and 064). Nothing is deleted, so a hike logged on one still opens.

After adding a state, run the audit for it. To put one trail back: `delete from apex_private.trail_audit where trail_id = '...'`, then `select apex_private.rebuild_trail_search('GA')`.

## Place data (for trail search)

Standard library only. Run with `python3 -I`, and keep downloaded files in their own folder outside the repo.

```sh
# GNIS waterfalls, summits and lakes (50 states and DC). Download
# DomesticNames_National_Text.zip from the USGS (prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/)
# and extract it into an empty folder.
python3 -I scripts/catalog/places.py features ~/Apex-data/gnis/Text/DomesticNames_National.txt ~/Apex-data/features.ndjson

# Notable places with an English Wikipedia article, from Wikidata.
python3 -I scripts/catalog/places.py notable ~/Apex-data/notable.ndjson --cache ~/Apex-data/wikidata --features ~/Apex-data/features.ndjson

# Waterfall points from saved OpenStreetMap (Overpass) JSON files; reads files only.
python3 -I scripts/catalog/places.py waterfalls ~/Apex-data/osm/conus.json ~/Apex-data/osm/ak.json ~/Apex-data/osm/hi.json ~/Apex-data/waterfalls.ndjson

# Paths graded alpine (sac_scale 4 to 6), with their lines, from saved Overpass JSON files; reads files only.
python3 -I scripts/catalog/places.py grades ~/Apex-data/osm-grades/conus.json ~/Apex-data/osm-grades/ak.json ~/Apex-data/osm-grades/hi.json ~/Apex-data/graded.ndjson

# The state of each notable place and waterfall, from the same GNIS file.
python3 -I scripts/catalog/places.py locate ~/Apex-data/gnis/Text/DomesticNames_National.txt ~/Apex-data/notable.ndjson ~/Apex-data/waterfalls.ndjson --out-dir ~/Apex-data/located
```

`features.ndjson` lines are `{id, name, kind, state, lon, lat}` with kind `summit`, `waterfall` or `lake`. `notable.ndjson` lines are `{qid, name, kind, lon, lat, languages}` with kind `peak`, `waterfall`, `lake`, `park`, `canyon`, `beach` or `trail`; `languages` is the number of Wikipedia editions (Wikidata sitelinks), and an item with several coordinates or types appears once.

`notable` asks the Wikidata query service for the 2° tiles that hold at least one GNIS feature (so run `features` first; this skips ocean and foreign land and includes the Aleutians), one at a time, 5 seconds apart, and caches each tile in `--cache`, so a rerun resumes. A tile that times out, or whose reply is cut off, is split into four, down to 0.25°; a tile that still fails is listed at the end and the run exits non-zero. Retry-After is honoured up to 10 minutes. Three HTTP 429s in a row stop the run with a non-zero exit; run the same command again later. `--only-tile "-106,38"` fetches one tile (south-west corner) for testing. It first checks that each type id still has the expected English label. Zoos, aquariums, amusement parks, botanical gardens, museums and squares are excluded, and an excluded type beats an included one.

Load the four files with the same `APEX_DB_URL` as the trails, after migration `050`. It makes the two place tables and the graded paths match the files (upserting, and removing rows no longer in them), scores every catalog trail one state at a time, and prints how many are well known per state. A missing file, one with under half the rows already loaded, or a place file with rows that have no state, stops the run before anything changes. If scoring a state fails, the others are still scored and the run ends with an error naming the states to rerun. A rerun gives the same result. `load_catalog.py` rescores the states it loads.

```sh
.venv/bin/python -I scripts/catalog/load_places.py ~/Apex-data/located/notable.ndjson ~/Apex-data/features.ndjson ~/Apex-data/located/waterfalls.ndjson ~/Apex-data/graded.ndjson
```

Migration `050` also has a short list of trails that are never called well known because they need ropes, climbing or a canyon permit. `load_places.py` doesn't touch it. To add one, insert its id and the reason into `apex_private.not_well_known`, then run `select apex_private.rebuild_trail_search('WA')` for its state.

Then run `supabase/checks/search_checklist.sql` (read-only). To try changes away from the live project, see `scripts/search/local_db.sql`. The whole release, in order, is under "Release day" below.

Tests: `python3 -I -m unittest discover -s scripts/catalog -p 'test_places.py'` (the Wikidata tests run against a local HTTP server).

`locate` gives each row the state of the nearest GNIS point of any class (towns, islands, capes and streams too, about a million) and drops a row more than 20 km from one, because Apex covers US trails only. That loses Channel Islands National Park, whose point is in open water; a limit that kept it would let in much of Vancouver. Places just over a border stay, with the US state next door. `features.ndjson` already has states, so it skips this step.

`waterfalls.ndjson` rows use the features shape (`id` `osm/<node id>`, `name` possibly empty, `state` null). Golf, water wheel and fountain names and `man_made` or fountain-tagged nodes are skipped, and a file with an Overpass `remark` (a partial answer) is refused. The input files came from a single owner-approved Overpass request; the scripts themselves still never call an OpenStreetMap server.

`graded.ndjson` lines are `{id, grade, line}`: `id` `osm/<way id>`, `grade` 4, 5 or 6 (the alpine grades, where hands are needed), `line` as `[lon, lat]` points. A way in two files appears once, one with a bad point is skipped, and a file with a `remark` is refused. Milder grades are skipped, so a path that isn't there isn't necessarily easy. Like the waterfalls, the files came from owner-approved Overpass requests. Scoring uses them to keep climbing routes out of the well-known trails.

Licences: Wikidata is CC0; GNIS is public domain (USGS); waterfall points and path grades are © OpenStreetMap contributors (ODbL).

## Release day (trail search)

In this order. Each step that changes something live needs the owner's yes when it comes up, and the owner runs every command that uses `APEX_DB_URL`, in their own terminal. Run everything from the top of the repo. This Mac's `psql` is `/opt/miniconda3-pbe/envs/apex-pg/bin/psql`.

1. **Confirm the live commit and merge it.** In Expo, read the commit of the newest update on the production channel (`eas update:list`) and of the store build. It was `657d61b` when this branch was cut. If a newer one is live, merge it into this branch, then run `npm run typecheck`, `npm test` and the local SQL checks again. If it brought a migration numbered 050 or more, renumber this one first.
2. **Apply migration 050** at a quiet hour: for a moment it holds up writes to trails. If it stops with `canceling statement due to lock timeout`, something was using the table. Nothing is broken: run the whole file again. It is safe to run more than once.
3. **`supabase/checks/migration_status.sql`**: every row true, with row 41 for migration 050.
4. **Load the places and score the trails**: `load_places.py`, with the four files as above. Expect `23586 places, 152411 features, 954 graded paths; removed 0 no longer in the files`, then a `scored XX: n` line for every state, then one `well known:` line. There must be no `Not scored` line. If there is one, run the command it gives for each state named. Until a state is scored, a filter search there says its trails couldn't be loaded.
5. **`supabase/checks/search_checklist.sql`**: every row true.
6. **Read every well-known trail**, steepest first in each state:

   ```sh
   psql "$APEX_DB_URL" -q --csv -f scripts/search/well_known_export.sql > ~/Apex-data/well-known.csv
   ```

   The local test data has only 8,761 trails, so most of this list has never been read. Look for climbs, scrambles, glaciers and routes that need ropes or a permit. Add each one's `id` and the reason to `apex_private.not_well_known`, both on the server and in migration 050, then run `select apex_private.rebuild_trail_search('XX');` for its state. Export again, and run the check list again.
7. **Timings**, as the signed-out role, cold and then warm:

   ```sh
   psql "$APEX_DB_URL" -q -f scripts/search/timings.sql
   ```

   It covers Denver and New York nearby; Denver and Los Angeles with waterfall and with easier; California as a whole state, plain and with waterfall; and the names "lake trail", "creek trail", "mountain trail" and "mount". **Stop if any is above 500 ms** and fix it before going on.
8. **Phone pass**: search, near me allowed and refused, offline, signed out, and VoiceOver on a result.
9. **Privacy page**: publish the wording the owner approved. It has to be live before the update.
10. **The app update.** Check once more that nothing newer than the commit in step 1 is live, then send it.

**Going back.** Republish the update that was live before (`eas update:republish`). Leave migration 050 and its data: it only adds things, and versions already installed never call it. If only the search on the server is wrong, fix its function in 050 and run the file again.
