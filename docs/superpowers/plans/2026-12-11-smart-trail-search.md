# Smarter Trail Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Typing a US city, state, park or plain request ("waterfalls near me") shows good trails there, with well-known ones first.

**Architecture:** Public place data is loaded once into private tables and turned into one stored score per catalog trail. Three new database functions read it. On the phone, pure functions parse the text and choose the place; one function runs the search and returns a plain result that the screen draws.

**Tech Stack:** Expo SDK 57, TypeScript, Zustand, Supabase (Postgres 17, PostGIS 3.3, pg_trgm), Mapbox Geocoding v6, Python 3 for data loading, node test runner for `lib/`, jest for screens.

**Spec:** `docs/superpowers/specs/2026-12-11-smart-trail-search-design.md`

## Global Constraints

- Read https://docs.expo.dev/versions/v57.0.0/ before writing Expo code. No new native packages: this ships as an app update.
- Work in a new worktree on branch `feat/smart-search`, cut from `657d61b` (the code live users run). Not from `main` or `fix/search-and-social`: both lack migrations 044–049 from the release line.
- The new migration is `050_smart_search.sql`. Never change `search_catalog`, `catalog_near`, `popular_near` or `trails_api`.
- Never show catalog distance or climb. Never show how many hikers loved, ranked or hiked a trail in search or on Home.
- The word "popular" is not used for automatic picks. Use "Well known nearby" and "Easier".
- `lib/*.ts` files covered by node tests import siblings with a `.ts` ending and never use `@/` for runtime imports.
- Radius: 40 miles = 64,374 m; 60 miles = 96,561 m (also the maximum); "In town" = 5 miles = 8,047 m.
- Needs the owner's yes, each time: the two downloads in Tasks 1 and 2, any commit, applying migration 050 to the live project, loading live data, editing the live privacy page, and sending the app update. Nothing else touches the live database except read-only queries.
- Commit steps below run only if the owner has said yes to commits on `feat/smart-search`.

## Review Focus

1. Typing quickly, so an older answer arrives after a newer one: only the newest text's results show. (Task 7)
2. `%`, `_`, quotes, accents or emoji in the search: treated as plain text, never as wildcards, never an error. (Task 2)
3. A place outside the US ("Banff"): name matches still show, with "Apex covers US trails for now." (Task 5)
4. "Near me" from somewhere with no catalog trails within 60 miles: says so, never an empty screen. (Task 5)
5. Tapping a filter that has no match ("Waterfalls" in Ames): says none within 60 miles, and the other filters stay tappable. (Task 7)

## Files

| File | Job |
|---|---|
| `scripts/catalog/places.py` | Read Wikidata and GNIS into two NDJSON files |
| `scripts/catalog/test_places.py` | Tests for its pure parts |
| `scripts/catalog/load_places.py` | Load both files and rebuild the scores |
| `scripts/search/local_db.sql` | Roles and tables for a throwaway local database |
| `supabase/migrations/050_smart_search.sql` | Tables, scoring, three functions |
| `supabase/checks/search_checklist.sql` | The spec's check list as pass/fail rows |
| `lib/searchText.ts` | Text → request |
| `lib/searchPlaces.ts` | Choose a place from candidates |
| `lib/trailSearchRules.ts` | Order, trim and de-duplicate results |
| `lib/trailSearch.ts` | Calls the server and Mapbox, returns one result |
| `lib/searchSuggestions.ts`, `stores/recentSearchStore.ts` | Chips and recent searches |
| `hooks/useTrailSearch.ts` | Debounce and newest-wins |
| `components/search/*` | `TrailResultRow`, `SearchStart`, `SearchResults`, `HomeSearchBar` |

---

### Task 0: Set up the branch

- [ ] **Step 1:** Check free space with `df -h /System/Volumes/Data` (4.9 GB on 2026-12-11). Stop and tell the owner if any step in this plan would leave under 2 GB.
- [ ] **Step 2:** Create the worktree `/Users/akash/Apex-search` on `feat/smart-search` from `657d61b`. For packages, first compare `package-lock.json` with `/Users/akash/Apex` and `/Users/akash/Apex-ota-dec11`. If one matches and has `node_modules`, clone it with `cp -cR` (shares disk space on APFS) instead of a fresh install.
- [ ] **Step 3:** Copy this plan and the spec from `/Users/akash/Apex` into the worktree: both are uncommitted, so the new branch doesn't have them.
- [ ] **Step 4:** Run `npm run typecheck` and `npm test` before changing anything. Expected: pass. Record any failure that was already there.
- [ ] **Step 5:** Ask the owner once whether to commit on this branch as tasks finish. If yes, commit the two documents first: `docs: smarter trail search design and plan`.

If tasks go to subagents, this session asks the owner every question and passes the answer on. A subagent never asks, and never assumes a yes.

---

### Task 1: Place data, and a check that it is good enough

**Files:** Create `scripts/catalog/places.py`, `scripts/catalog/test_places.py`. Modify `scripts/catalog/README.md`.

**Interfaces — Produces:**
- `notable.ndjson`: `{"qid","name","kind","lon","lat","languages"}`, kind one of `peak waterfall lake park canyon beach trail`
- `features.ndjson`: `{"id","name","kind","state","lon","lat"}`, kind one of `summit waterfall lake`

- [ ] **Step 1: Get the owner's yes to the download.** File: `DomesticNames_National_Text.zip`, 47 MB, from the US Geological Survey (`prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/`). Extract into its own empty folder, outside the repo. Never run anything from that folder. Read the file's real header line and correct the column names in Step 2 if they differ.

- [ ] **Step 2: Write failing tests** in `test_places.py` (`unittest`):

```python
def test_gnis_row_becomes_a_feature(self):
    row = {"feature_id": "1", "feature_name": "Minnehaha Falls", "feature_class": "Falls",
           "state_name": "Georgia", "prim_lat_dec": "34.75", "prim_long_dec": "-83.48"}
    self.assertEqual(feature(row), {"id": "gnis/1", "name": "Minnehaha Falls", "kind": "waterfall",
                                    "state": "GA", "lon": -83.48, "lat": 34.75})

def test_gnis_skips_unplaced_and_other_classes(self):
    base = {"feature_id": "1", "feature_name": "X", "state_name": "Georgia"}
    self.assertIsNone(feature({**base, "feature_class": "Falls", "prim_lat_dec": "0", "prim_long_dec": "0"}))
    self.assertIsNone(feature({**base, "feature_class": "Church", "prim_lat_dec": "34", "prim_long_dec": "-83"}))

def test_kind_prefers_the_specific_type_and_drops_attractions(self):
    self.assertEqual(kind({"park", "waterfall"}), "waterfall")
    self.assertIsNone(kind({"park", "zoo"}))

def test_title_loses_its_bracket(self):
    self.assertEqual(clean("Twin Falls (Washington)"), "Twin Falls")
    self.assertEqual(clean("Grant Park, Atlanta"), "Grant Park")
```

- [ ] **Step 3: Run** `python3 -I -m unittest discover -s scripts/catalog -p 'test_places.py'`. If `-I` blocks the sibling import, run the test file by path with `sys.path` set inside it. Expected: fails, no `places` module.

- [ ] **Step 4: Implement** `feature(row) -> dict | None`, `kind(types: set[str]) -> str | None`, `clean(title) -> str`, and a command line:
  - `places.py features <gnis.txt> <out.ndjson>`. GNIS is pipe-separated with a header; read columns by name. Classes: Falls → waterfall, Summit → summit, Lake → lake. Keep the 50 states and DC.
  - `places.py notable <out.ndjson> --cache <dir>`. Query `query.wikidata.org/sparql` in 2° × 2° tiles covering the states (`wikibase:box`), one tile at a time, 5 seconds apart, saving each tile so a rerun resumes. On HTTP 429 wait for `Retry-After`; stop after 3 in a row. On a timeout, split that tile into four and continue. User agent `trail-catalog-research/0.1`, no contact details.
  - Only items with an English Wikipedia article. Types, matched through "subclass of": waterfall Q34038, mountain Q8502, lake Q23397, canyon Q150784, beach Q40080, trail Q628179, park Q22698, protected area Q473972. Excluded: zoo Q43501, aquarium Q2281788, amusement park Q194195, botanical garden Q167346, museum Q33506, square Q174782.
  - Before the first tile, fetch the English label of each of those ids and stop if any label doesn't contain its expected word.
  - Preference order for `kind`: waterfall, peak, canyon, beach, trail, lake, park.

- [ ] **Step 5: Run the tests.** Expected: 4 pass.

- [ ] **Step 6: Coverage check (stop point).** Build both files, then count features within 40 miles of Denver, Athens GA, Ames IA, Anchorage and Dahlonega. Pass: Denver and Anchorage each have 5 or more waterfalls, and Dahlonega has 15 or more. Zero in Ames is fine. If it fails, stop and tell the owner: the waterfall filter then rests on trail names only.

- [ ] **Step 7: Document** both commands and the sources' licences (Wikidata CC0, GNIS public domain) in `scripts/catalog/README.md`. Commit: `feat: build place data for trail search`.

---

### Task 2: Database tables, scoring and functions

**Files:** Create `supabase/migrations/050_smart_search.sql`, `scripts/search/local_db.sql`, `scripts/catalog/load_places.py`, `supabase/checks/search_checklist.sql`. Modify `supabase/checks/migration_status.sql`, `scripts/catalog/load_catalog.py`.

**Interfaces — Produces** (all `stable security definer`, `search_path = public, extensions`, granted to `anon, authenticated`):

```sql
find_places(q text, near_lon float8 default null, near_lat float8 default null, lim int default 5)
  returns table(id text, name text, kind text, state text, lon float8, lat float8, languages int, away_m float8)

trails_by_place(lon float8 default null, lat float8 default null, radius_m int default 64374, st text default null,
  known boolean default null, feature text default null, effort text default null, shape text default null, lim int default 30)
  returns table(id uuid, name text, region text, tag text, well_known boolean, lon float8, lat float8, away_m float8)

search_trails(q text, st text default null, near_lon float8 default null, near_lat float8 default null,
  feature text default null, effort text default null, shape text default null, lim int default 30)
  returns the same columns as trails_by_place
```

`tag` is `summit`, `waterfall`, `lake` or null. `feature` takes the same three values. `effort` is `easier` or `harder`. `shape` is `loop` or `out-and-back`.

- [ ] **Step 1: Get the owner's yes** to install Postgres 18 and PostGIS from conda-forge (17 has no matching PostGIS package; live is 17, so use nothing newer than 17 supports) into a separate conda environment, `apex-pg`. This Mac has no Docker, `psql` or Supabase CLI, and 4.9 GB free, so run `conda create --dry-run` first and report the size. Stop if it would leave under 2 GB.

- [ ] **Step 2: Local database.** `local_db.sql` creates roles `anon` and `authenticated`, schemas `extensions` and `apex_private`, the extensions, and a `public.trails` table with the live columns and indexes. Fill it with real catalog rows within 60 miles of Atlanta, Denver, Boulder, Seattle, Dahlonega, Ames, Anchorage, Twin Falls ID and Zion: list ids with a read-only query, then have a script POST them to `/rest/v1/rpc/catalog_trails` in batches of 200 and write straight to a scratchpad file, so the rows never pass through the conversation. Get the address and public key from the Supabase tools, not from `.env`. Keep this data out of the repo.

- [ ] **Step 3: Write the check list first** as `search_checklist.sql`, one `(step, ok)` row per line below, in the style of `migration_status.sql`. "Known near X" means `trails_by_place` at X, `known => true`, radius 96,561.
  - Denver: known includes `Mount Morrison Trail` and a name starting `Bear Peak`
  - Atlanta: known includes `Stone Mountain Trail` and `Kennesaw Mountain Trail`
  - Seattle: known includes `Mount Si` and `Twin Falls Trail`
  - Dahlonega: known includes `Blood Mountain` and `Yonah Mountain Trail`
  - Anchorage: at least 3 known
  - Ames: known returns none of `Vet Med Trail`, `University Boulevard Trail` (High Trestle Trail has its own article, so it may qualify)
  - Zion: `find_places('zion')` first row is the national park; known there includes `Angels Landing`
  - `find_places('denver zoo')` returns no zoo
  - `search_trails('stone mountain')` first row's name starts `Stone Mountain`
  - `search_trails('twin falls')` first row's name starts `Twin Falls`
  - `search_trails('crystal lake juneau')` still finds Crystal Lake Trail in Juneau (add that row to the local data)
  - `search_trails` with `'%%%'`, `'___'`, `''''`, `'café 🏔'` runs without error, and the first two return no rows
  - Dahlonega with `feature => 'waterfall'`: at least 1 row, and every row tagged `waterfall`
  - `lim => 9999` returns at most 50 rows; `radius_m => 9999999` returns nothing over 96,561 m away
  - A catalog trail with no `trail_search` row still appears in `search_trails` and in `trails_by_place` without `known`
  - `anon` can run all three functions but can't select from the three tables

- [ ] **Step 4: Run it.** Expected: fails, functions missing.

- [ ] **Step 5: Write the migration.**
  - `apex_private.notable_places(qid text primary key, name, kind, state, point geography(point,4326), languages int)`
  - `apex_private.feature_points(id text primary key, name, kind, state, point)`
  - `apex_private.trail_search(trail_id uuid primary key references public.trails on delete cascade, state text, base_score real, well_known, clutter, is_summit, is_waterfall, is_lake boolean not null, effort text)`
  - Row security on; all rights revoked from `public, anon, authenticated`. GiST indexes on both points, trigram index on `lower(name)` of `notable_places`.
  - `apex_private.rebuild_trail_search(only_state text default null) returns integer`, not callable by `anon` or `authenticated`. Curated rows (`trails.state` null) take the last two letters of `region` when it ends in `, XX`, else the state of the nearest `feature_points` row. The score:

```sql
-- fame: best notable place within 3,000 m of the line
ln(languages + 1) * case
  when similarity(lower(trail.name), lower(place.name)) >= 0.5 then 2
  when metres <= 150 then 1.5
  when metres <= 800 then 0.7
  else 0.25 end
-- base_score
coalesce(fame, 0) + least(coalesce(elevation_gain_m, 0), 600) / 400.0
  - (case when clutter then 1 else 0 end) - (case when distance_km < 1 then 1 else 0 end)
-- clutter
name ~* '\y(greenway|bike|beltline|connector|unofficial|academy|horse|boulevard)\y|route$'
-- well_known
state is null  -- curated
  or (not clutter and base_score >= 3.0 and (best similarity >= 0.5 or best metres <= 150))
```

  - Features: summit within 150 m, waterfall or lake within 300 m, or the name contains `falls|waterfall`, `peak|summit`, or `lake` as a whole word. `tag` picks waterfall, then summit, then lake.
  - Effort, matching `lib/trailDifficulty.ts`: `sqrt(gain_ft * 2 * miles)` below 50 is `easier`, 150 or more is `harder`, otherwise null.
  - `trails_by_place`: with `known => true`, order by `base_score - away_m / 96561`; otherwise by `clutter or distance_km < 1`, then `away_m`. With `st` and no point, filter by state, order by `base_score`, and return `away_m` null. With neither, return nothing.
  - Both trail functions left-join `trail_search`. A trail with no row yet counts as score 0, not well known, no tag.
  - `search_trails`: same matching as the live `search_catalog` (migration 047 in this branch), with `%`, `_` and `\` escaped. Order: exact name, name prefix, name contains, all words match, then `base_score - coalesce(away_m, 0) / 96561`. Under 3 letters returns nothing.
  - `find_places`: matches on the name, or the name without a trailing "National Park" or "State Park". Order: exact, prefix, then `languages`.
  - If a check fails, change only the 3.0 cut-off or the clutter words, and record the change in the spec.

- [ ] **Step 6: Write `load_places.py`.** Same shape as `load_catalog.py`: reads `APEX_DB_URL`, never prints it, upserts in batches of 400, sets each notable place's state from the nearest feature point, calls `rebuild_trail_search` one state at a time with no statement timeout, then prints well-known counts per state. Running it twice gives the same result. `load_catalog.py` also calls `rebuild_trail_search` for the states it loaded, when the function exists, so new trails get scores.

- [ ] **Step 7: Load the local database and run the check list.** Expected: every row `ok`. Read the known lists for all nine places by eye and paste them in the task report.

- [ ] **Step 8: Speed.** `explain (analyze)` each function for Denver. Expected: index scans on `trails`, and under 500 ms. This is a small data set; Task 9 measures again on live.

- [ ] **Step 9:** Add a row for 050 to `migration_status.sql`. Commit: `feat: trail search scoring and functions (migration 050, not applied)`.

---

### Task 3: Understand the text

**Files:** Create `lib/searchText.ts`, `lib/searchText.test.ts`. Modify `lib/placeLabel.ts` (export `US_STATES`).

**Interfaces — Produces:**

```ts
export type Feature = 'summit' | 'waterfall' | 'lake';
export type Filters = { feature?: Feature; effort?: 'easier' | 'harder'; shape?: 'loop' | 'out-and-back' };
export interface SearchRequest { place: string | null; nearMe: boolean; radiusM: number | null; filters: Filters }
export interface ParsedSearch {
  name: string;             // trimmed text, for matching trail names
  typed: string;            // without leading or trailing filler and without the state
  state: string | null;     // "CO"
  wholeState: boolean;      // the search is just a state
  request: SearchRequest | null; // null when there are no request words
  unsupported: ('dogs' | 'kids' | 'shade' | 'parking')[];
}
export function parseSearch(text: string): ParsedSearch;
```

The caller tries `typed` as a place or trail name first, and uses `request` only when that finds no exact match. That keeps "Twin Falls", "Salt Lake City" and "Hard Labor Creek" working.

- [ ] **Step 1: Write failing tests**, one per row:

| Text | Expected |
|---|---|
| `Denver` | typed `denver`, request null |
| `Atlanta trails`, `best hikes in Atlanta` | typed or request place is `atlanta`, no filters |
| `Boulder, CO`, `boulder colorado` | typed `boulder`, state `CO` |
| `Colorado` | wholeState true, state `CO` |
| `waterfalls near me` | nearMe, feature `waterfall`, place null |
| `easy hikes near Atlanta` | effort `easier`, place `atlanta` |
| `waterfalls within 20 miles of Boulder` | radiusM 32187, place `boulder` |
| `within 500 miles of Boulder` | radiusM 96561 |
| `loop trails near Seattle` | shape `loop`, place `seattle` |
| `Twin Falls` | typed `twin falls`, request null |
| `Salt Lake City` | typed `salt lake city`, request null |
| `Hard Labor Creek` | typed `hard labor creek` |
| `easy waterfalls` | nearMe, both filters |
| `dog friendly hikes Denver` | unsupported `['dogs']`, typed `denver` |
| `   `, `🏔`, 500 characters | no throw; name at most 60 characters |

- [ ] **Step 2: Run** `node --experimental-strip-types --test lib/searchText.test.ts`. Expected: fails.
- [ ] **Step 3: Implement.** Singular "falls", "lake", "peak" and "summit" count as request words only when "near", "in", "around", "within" or "near me" follows, or when the whole text is request words. Plurals "waterfalls", "lakes", "peaks" and "summits" always count. Word lists are in the spec's table.
- [ ] **Step 4: Run again.** Expected: pass. Commit: `feat: understand plain trail searches`.

---

### Task 4: Choose the place

**Files:** Create `lib/searchPlaces.ts`, `lib/searchPlaces.test.ts`.

**Interfaces — Produces:**

```ts
export interface SearchPlace {
  id: string; name: string; label: string; // "Denver, CO"
  kind: 'town' | 'state' | 'outdoors';
  state: string | null; point: [number, number] | null; languages: number;
}
export function mapboxPlaces(json: unknown): SearchPlace[];       // US towns only
export function outdoorPlaces(rows: unknown): SearchPlace[];      // find_places rows
export function statePlace(code: string): SearchPlace;
export function foreignMatch(typed: string, json: unknown): boolean; // an exact-name Mapbox result outside the US
export function choosePlace(typed: string, state: string | null, places: SearchPlace[], near: [number, number] | null):
  { place: SearchPlace | null; also: SearchPlace[]; suggestions: SearchPlace[] };
```

- [ ] **Step 1: Write failing tests:**
  - `denver` with CO, NC and PA, no location: CO (first from Mapbox); `also` is the other two
  - `denver` with state `PA`: Pennsylvania
  - `athens` near Atlanta, with Ohio first: Georgia
  - `zion` with Zion IL and Zion National Park (20 languages), no location: the park
  - `zion` near Chicago: Illinois, with the park in `also`
  - `twin falls` with Twin Falls ID and Twin Falls WA (7 languages), no location: the Idaho town
  - `denv`: place null, Denver in `suggestions`
  - `also` never has more than 3; places in the same state within 5 miles with the same name collapse into one
  - `foreignMatch('banff', …)` is true for Banff, Alberta and false for a US-only result
  - A Canadian Mapbox result is dropped; malformed JSON gives `[]`
- [ ] **Step 2: Run** `node --experimental-strip-types --test lib/searchPlaces.test.ts`. Expected: fails.
- [ ] **Step 3: Implement.** An exact match ignores case, accents and a trailing "National Park" or "State Park", and nothing else (so "Cleveland" never means Cleveland National Forest). Among exact matches: the nearest one within 100 miles of the hiker; otherwise the best-known outdoor place with 10 or more languages; otherwise the first town; otherwise the first outdoor place.
- [ ] **Step 4: Run again.** Expected: pass. Commit: `feat: choose the place a search means`.

---

### Task 5: Run a search

**Files:** Create `lib/trailSearchRules.ts`, `lib/trailSearchRules.test.ts`, `lib/trailSearch.ts`, `tests/trail-search.test.ts`.

**Interfaces — Consumes:** Tasks 2, 3 and 4. **Produces:**

```ts
// trailSearchRules.ts
export interface TrailHit { id: string; name: string; region: string; tag: Feature | null; wellKnown: boolean;
  point: [number, number] | null; awayM: number | null }
export function dedupeHits(hits: TrailHit[]): TrailHit[];   // same name within 3,219 m: keep the first
export function pickKnown(hits: TrailHit[], radiusM: number | null): TrailHit[]; // max 10
export function awayLabel(awayM: number | null): string | null; // "14 mi away"; miles, like lib/format.ts

// trailSearch.ts
export type SearchStatus = 'ready' | 'needs-location' | 'offline' | 'failed';
export interface SearchResult {
  status: SearchStatus; place: SearchPlace | null; nearMe: boolean;
  also: SearchPlace[]; suggestions: SearchPlace[];
  yours: Trail[]; best: TrailHit | null; known: TrailHit[]; more: TrailHit[]; named: TrailHit[]; notes: string[];
}
export interface SearchOptions { near: [number, number] | null; trails: Trail[]; picked?: SearchPlace;
  filters?: Filters; inTown?: boolean; signal?: AbortSignal }
export async function runSearch(text: string, options: SearchOptions): Promise<SearchResult>;
export async function trailsNear(point: [number, number], options?: { known?: boolean; limit?: number }): Promise<TrailHit[]>;
```

- [ ] **Step 1: Write failing rule tests** (node): `pickKnown` returns only hits within 64,374 m when there are 6 or more there, all within 96,561 m when there are fewer, and only those within `radiusM` when it is set. `dedupeHits` keeps two "Lake Trail" 10 miles apart and drops one 1 mile apart. `awayLabel` gives `0.4 mi away` under 10 miles, `14 mi away` from 10 up, and null for null.
- [ ] **Step 2: Write failing `runSearch` tests** (jest, mocked Supabase and `fetch`):
  - `Denver`: calls `trails_by_place` at Denver, twice (known at 96,561 m, then the rest); no hit appears in two sections
  - `stone mountain`, also a town: `best` is the trail, `place` is the town
  - `waterfalls near me` without location: `needs-location`, and Mapbox is never called
  - `waterfalls near me` with location, no rows: note `No waterfall trails within 60 miles.`
  - `near me` far from every trail: note `No trails in Apex within 60 miles of you yet.`
  - `Banff`: named matches, no place, note `Apex covers US trails for now.` when Mapbox's only exact match is outside the US
  - `dog friendly hikes Denver`: Denver results, note `Apex doesn’t know which trails allow dogs yet.`
  - Mapbox fails: named matches still come back, status `ready`
  - Supabase returns `PGRST202`: falls back to `searchCatalog`, status `ready`
  - Supabase returns another error: `failed`. Network failure: `offline`, with saved trails in `named`
  - A trail of the hiker's own, or of someone they follow, is in `yours` and nowhere else
- [ ] **Step 3: Run** `node --experimental-strip-types --test lib/trailSearchRules.test.ts` and `npx jest tests/trail-search.test.ts`. Expected: fail.
- [ ] **Step 4: Implement.** Mapbox request: same endpoint as `PlaceSearchField`, without `country=us`, so foreign matches can be recognised; types `place,locality`; limit 5; `proximity` when location is known, rounded to 2 decimals. Run the Mapbox, `find_places` and `search_trails` calls together, then the two `trails_by_place` calls. `yours` is `source === 'user'` trails only, through `searchTrails`. `more` is capped at 20. Unsupported notes for the others: `Apex doesn’t know which trails suit kids yet.`, `Apex doesn’t know which trails have shade yet.`, `Apex doesn’t have parking details yet.`
- [ ] **Step 5: Run again.** Expected: pass. Commit: `feat: run place and name searches together`.

---

### Task 6: Recent and suggested searches

**Files:** Create `lib/searchSuggestions.ts`, `lib/searchSuggestions.test.ts`, `stores/recentSearchStore.ts`, `tests/recent-searches.test.ts`. Modify `lib/queryClient.ts` (the `SIGNED_OUT` handler).

**Interfaces — Produces:** `suggestedSearches(month: number): string[]` (1–12); `useRecentSearches` with `{ items: string[]; add(text): void; remove(text): void; clear(): void }`.

- [ ] **Step 1: Write failing tests.** The three texts are `Waterfalls near me`, `Summits near me`, `Easier hikes near me`. Months 3–8 put waterfalls first, 9–10 summits, 11–2 easier. The store keeps the newest 8, moves a repeat to the top ignoring case, ignores text under 3 letters, stores text only (never coordinates), and is empty after a `SIGNED_OUT` event.
- [ ] **Step 2: Run both; expected: fail.**
- [ ] **Step 3: Implement**, following `stores/goalStore.ts`, saved under `apex-recent-searches`. Account deletion already signs out, so it needs no separate code; the test covers the event.
- [ ] **Step 4: Run again.** Expected: pass. Commit: `feat: recent and suggested searches`.

---

### Task 7: The search screen

**Files:** Create `hooks/useTrailSearch.ts`, `components/search/TrailResultRow.tsx`, `components/search/SearchStart.tsx`, `components/search/SearchResults.tsx`, `tests/trails-screen.test.tsx`. Modify `app/trails.tsx`. Delete `hooks/useCatalogSearch.ts` only if `components/log/TrailNameField.tsx` no longer needs it (today it does, so keep it).

**Interfaces — Produces:** `useTrailSearch(text, { picked, filters, inTown }): { result: SearchResult | null; loading: boolean; retry(): void }`. The route `/trails` accepts `?focus=1` and `?q=<text>`.

- [ ] **Step 1: Write failing screen tests:**
  - Nothing typed, no location: "Near me" button, the three chips and the 23 trails; permission is not requested until "Near me" is tapped
  - Nothing typed, with location: "Well-known near you"
  - Tapping a recent search runs it; each has a remove button; "Clear" empties the list
  - `Denver`: heading `Denver, CO`, "Also" places, "Well known nearby", four chips, "More trails nearby", `Trails named “Denver”`
  - Only other trails near Ames: no "Well known nearby", heading `Trails near Ames, IA`
  - Rows show distance away, never a catalog length and never "Not hiked yet"; a hiked trail shows the hiker's own distance
  - Two texts typed in a row, with the first answer arriving last: only the second's results show
  - "Waterfalls" in Ames: the "No waterfall trails within 60 miles" note, and the other chips still work
  - `failed`: "Couldn’t search." and "Try again", which searches again; never "No trails match"
  - `offline`: "You’re offline. Showing saved trails."
  - Nothing found: "No trails match. Try a nearby town, or Near me. You can still name it when you log the hike."
  - Permission already refused: "Near me" opens Settings
- [ ] **Step 2: Run** `npx jest tests/trails-screen.test.tsx`. Expected: fail.
- [ ] **Step 3: Implement.** Wait 250 ms after typing; use `knownPosition()` and never ask for location while typing. Chips are `Summits`, `Waterfalls`, `Easier`, `In town`; one feature at a time; tapping again clears it; for a state search, hide `In town`. A search is saved to recents when a result or place is opened or the keyboard's search key is pressed, not on each letter. Opening a trail reuses the current `ensureTrail` behaviour. Keep the map credit line. Use existing colours, type and the `TrailCoverCard` list for the 23 trails. Every row and chip has an accessibility role and label, and is at least 44 points tall.
- [ ] **Step 4: Run again, then `npm run typecheck`.** Expected: pass.
- [ ] **Step 5: See it.** Run the web build at 390×844 in light and dark, with the database functions mocked or pointed at the local database. Screenshot: start, Denver, Ames, failed, offline.
- [ ] **Step 6: Commit:** `feat: search trails by place, park or plain words`.

---

### Task 8: Home

**Files:** Create `components/search/HomeSearchBar.tsx`. Modify `app/(tabs)/index.tsx` (`Header`, both Home layouts), `components/home/NearbyTrails.tsx`, `tests/home-dashboard.test.tsx`.

**Interfaces — Consumes:** `trailsNear` (Task 5), `fetchCatalogTrails`.

- [ ] **Step 1: Write failing tests.** Signed in and signed out, Home shows a button reading `Search a city, park or trail`, which opens `/trails?focus=1`; the header magnifier is gone. The nearby row reads `Well-known trails near you` when known trails come back, `Trails near you` when only others do, and `Popular on Apex` without location. Cards show distance away, never a catalog length or a hiker count. If the new function is missing, the row still fills from `popularNear`.
- [ ] **Step 2: Run** `npx jest tests/home-dashboard.test.tsx tests/home-tour.test.tsx`. Expected: the new ones fail.
- [ ] **Step 3: Implement.** The bar sits between the header and the week card, at the same height and corner radius as the field on the search screen. It is a button, not a text field. The row asks for up to 8 known trails, then fills with others. Cards need each trail's line, so load the ids with `fetchCatalogTrails` and keep the server's order.
- [ ] **Step 4: Run again.** Expected: pass. Screenshot Home signed in and signed out at 390×844, light and dark, and show the owner. Commit: `feat: search bar on Home, better nearby trails`.

---

### Task 9: Privacy text, full check and release gates

**Files:** Modify `site/app/privacy/page.tsx`, `ARCHITECTURE.md`.

- [ ] **Step 1: Privacy page.** Replace the Mapbox line with: `Mapbox: maps and place search. When you search for a place, Mapbox receives what you type and, if you allow location, your rough location.` Also correct the Location section: it says Apex uses location only while recording a hike, which is already untrue for trails near you and will be for "near me". Show the owner the new wording first. List the App Store privacy answers that may need changing for the owner; don't change them.
- [ ] **Step 2: Update `ARCHITECTURE.md`**: the trail catalog section, the new tables and the load commands.
- [ ] **Step 3: Full check.** `npm run typecheck` and `npm test`: all pass. Run the spec's search check list through the app against the local database.
- [ ] **Step 4: Review the whole branch** with a fresh reviewer, and fix what is confirmed.
- [ ] **Step 5: Ask the owner, one at a time, in this order:**
  1. Apply migration 050 to the live project. Then run `migration_status.sql`.
  2. Load the data: the owner runs `load_places.py` with `APEX_DB_URL` in their own terminal. Then run `search_checklist.sql` read-only on live, and time each function for Denver and New York. Over 500 ms: stop and fix before the next step.
  3. Publish the privacy page.
  4. One phone pass: search, near me allowed and refused, offline, signed out, VoiceOver on a result row.
  5. Send the app update to 1.0.4, built on this branch. Before sending, check no newer update has gone out since `657d61b`. Ask whether 1.0.3 also gets it.

**If it goes wrong after release:** republish the previous update. The migration only adds things, so it can stay; installed versions never call it.
