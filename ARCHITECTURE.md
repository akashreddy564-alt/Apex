# Apex — File Architecture

```
/
├── app.json · app.config.ts · eas.json      # Expo config; app.config.ts only swaps a local bundle id
├── AGENTS.md / CLAUDE.md                   # rules for coding agents (Expo docs, how we check)
│
├── app/                                    # expo-router screens
│   ├── _layout.tsx                         # providers, stack and screen titles
│   ├── (tabs)/                             # Home (feed + habit cards) · Log (record, rank) · Social
│   ├── trail/[id].tsx · trails.tsx         # trail page, catalog search
│   ├── flyover/[logId].tsx                 # 3D route flyover and video share
│   ├── summit.tsx                          # daily mountain-guessing game
│   ├── challenge/ · follows/               # monthly challenges, followers/following lists
│   ├── post/[id].tsx                       # one hike with likes and comments
│   ├── friend/[id].tsx                     # a person, with their hikes when you're friends
│   ├── add-friends · friend-requests       # search, QR, invite links, requests
│   ├── group/[id] · create-group · join-group
│   ├── org/[id] · verify-org               # verified school or company boards
│   ├── notifications · report · blocked
│   ├── account · username · goal · rankings · credits · delete-account
│
├── components/                             # by area
│   ├── feed/ · social/ · groups/           # PostCard, SignInGate, TermsAgreement, WeekCard, Leaderboard…
│   ├── trail/ · ranking/ · score/ · log/   # trail detail, ranking sheet, score badge, recording UI
│   ├── flyover/ · opening/ · habit/        # flyover WebView, opening screen, streak/goal/pick
│   ├── safety/ · settings/ · craft/        # report and block, settings rows, polished cards
│   └── motion/                             # haptics, CountUp, GrowBar, Skeleton, ContourTexture…
│
├── hooks/                                  # TanStack Query data hooks (feed, friends, groups,
│                                           # organizations, notifications) and device hooks
├── lib/                                    # pure rules with node tests (*Rules.ts, ranking, streak,
│                                           # weekRecap, orgRules…), Supabase clients, remoteSync
├── stores/                                 # Zustand: trail cache, rankings, goal, settings
├── data/                                   # catalog trails, opening-screen places
├── widgets/                                # expo-widgets: WeekRing, HikeActivity
├── tests/                                  # jest screen tests
│
├── supabase/
│   ├── migrations/                         # 001–035, run in order (see README)
│   ├── checks/                             # migration_status.sql, open_reports.sql
│   ├── seed/                               # test hikers, App Review account, catalog trails
│   └── functions/                          # org-verify (Resend), apple-token (Sign in with Apple)
│
├── site/                                   # Next.js landing page (Vercel), incl. /privacy /terms /support
└── docs/                                   # setup, security, releasing, specs and plans
```

## Data flow (ranking)

1. User finishes a live hike on `log` (`useTrailTracker.complete()`) or saves a past hike (`logPast`) → `hike_logs` (optimistic, offline). A past hike stores the chosen day, duration, and notes, then uses the same ranking path.
2. `PairwiseModal` opens with the new trail as challenger.
3. The user picks Loved, Fine, or Didn't like. `useTrailComparison` binary-searches that bucket's order, frozen at the start.
4. Undo walks a history stack. Too close inserts beside the current hike and stops. Nothing is written yet.
5. Place saves one ranking row (fractional `position`) and the session's `pairwise_comparisons`. The 0–10 score is derived from that position.

## Trail catalog

Two tiers, both `source = 'catalog'`:

- **Curated (23 trails):** hand-routed by `scripts/catalog/build.ts`, bundled in `data/catalogTrails.json` so they work offline. `state` is null.
- **Bulk (every named trail, by state):** `scripts/catalog/bulk_extract.py` reads one Geofabrik extract, turns named hiking routes, same-name footpaths and parks with unnamed paths into one line each, and adds elevation from the AWS Terrain Tiles open dataset. `bulk-all.sh` runs it state by state (one extract on disk at a time); `load_catalog.py` upserts the NDJSON into Supabase over a direct connection (`APEX_DB_URL`). `state` is the two-letter code.

The app never downloads the whole catalog. Migration 023 adds `search_catalog` (by name or town, nearest first), `catalog_near` (Finish suggestions) and `catalog_trails` (by id), all callable signed out. Fetched trails join the trail cache through `rememberTrails`. Sign-in sync pulls only `source = 'user'` trails, then fetches any catalog trail a hike or ranking points at.

### Trail search

Design: `docs/superpowers/specs/2026-12-11-smart-trail-search-design.md`.

**On the server (migration 050).** Five tables in `apex_private`, with row security on and no access for the API roles:

| Table | Holds | Source |
|---|---|---|
| `notable_places` | Parks, peaks, lakes and other outdoor places, and how many Wikipedias cover each | Wikidata (CC0) |
| `feature_points` | Summits, lakes and waterfalls | USGS GNIS (public domain); more waterfalls from OpenStreetMap (ODbL) |
| `graded_lines` | Paths graded alpine (`sac_scale` 4 to 6) | OpenStreetMap (ODbL) |
| `not_well_known` | Trails never called well known (ropes, climbing or a canyon permit), with the reason | By hand, in 050 |
| `trail_search` | One row per catalog trail: state, score, well known or not, features, effort, tag | Written by `apex_private.rebuild_trail_search(state)` |

The app calls three functions, signed in or out:

- `find_places`: outdoor places by name. Nothing under 3 letters or digits.
- `trails_by_place`: trails near a point or in a state. Well known ones by score and nearness; otherwise nearest first, with short trails and then city paths last. Leaves out names that say planned or closed.
- `search_trails`: trails by name or town, better known first among equal matches, misspellings last. Like `find_places`, it reads "mt" as "mount" and "mtn" as "mountain" (`spell_mount`, the same as `lib/mountWords.ts`).

`search_catalog`, `catalog_near` and `popular_near` are unchanged for installed versions. If 050 isn't on the server, the app falls back to `search_catalog`.

**In the app.**

1. `lib/searchText.ts` reads the text: place, state, filters, distance, "near me".
2. `lib/trailSearch.ts` (`runSearch`) asks Mapbox for towns, `find_places` for outdoor places and `search_trails` for names, side by side. Then it asks `trails_by_place` about the place chosen.
3. `lib/searchPlaces.ts` picks the place, and `lib/trailSearchRules.ts` puts each trail in one section. Both are pure, with node tests.
4. `lib/searchLabels.ts` writes the headings and notes. `hooks/useTrailSearch.ts` and `components/search/` draw the screen (`app/trails.tsx`).

Home's nearby row uses `trailsNear` through `lib/homeNearby.ts`. Nothing typed or located is logged. Recent searches stay on the phone as text only.

**Loading the data, in this order.** Commands and file formats are in `scripts/catalog/README.md`.

1. Migration 023, then the trails: `load_catalog.py`.
2. Migration 050.
3. The place files, made with `places.py`: `features`, then `notable` (it reads the features file), `waterfalls` and `grades`, then `locate`, which gives places and waterfalls their state.
4. `load_places.py` loads the four files and scores every trail, one state at a time.
5. `supabase/checks/migration_status.sql` and `search_checklist.sql`, both read-only.

Until step 4 has run, search works but nothing is well known and no trail has a tag. `load_catalog.py` rescores the states it loads, so later trail loads need nothing more.

**Trying it locally.** `scripts/search/local_db.sql` makes a throwaway database and `local_checks.sql` tests it. `real-search.harness.ts` runs the app's own search against it and prints what a hiker would see. It isn't part of `npm test`; the command is at the top of the file.

## Location package pin

`expo-location` is pinned to exactly `57.0.24` (no `^` or `~`). `plugins/withRecordingNotification.js` patches that version's `LocationTaskService.kt` (`buildServiceNotification`, the `setContentIntent` block at lines 89–90) to add Pause and Finish. Prebuild throws if that file or needle is missing. Revisit the pin and the plugin needle on any `expo-location` upgrade.
