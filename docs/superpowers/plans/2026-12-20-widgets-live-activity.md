# Widgets and Live Activity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new daily Switchback widget, a Week Ring with a goat mood and deadline (plus a friend line in the medium size), and a hike Live Activity with trail progress, climb left and a sunset countdown.

**Architecture:** As today, the widgets can't compute anything: pure builders in `lib/` make timeline props, and small sync modules in `lib/` push them through `expo-widgets`. Images (landmark photos, goat moods) are copied into `widgetsDirectory` by the app ahead of time.

**Tech Stack:** Expo SDK 57, `expo-widgets` 57.0.28, `@expo/ui/swift-ui`, `expo-file-system`, zustand, jest (`--forceExit`).

**Spec:** `docs/superpowers/specs/2026-12-20-widgets-live-activity-design.md`

## Global Constraints

- Work on branch `feat/widgets-glance` in a worktree cut from `origin/main` (1.0.5 builds from main). Never publish an OTA from main.
- Widget layout files (`widgets/*.tsx`) take everything through props and import nothing at runtime (the `'widget'` directive).
- Nothing in a widget needs the network to render. A missing image falls back to a plain background, never a blank widget.
- No new notifications. Friends show as name · trail · miles only.
- Colors already used: fg `#F4F1EA`/`#151816`, muted `#A3A69E`/`#5E625C`, bg `#09090B`/`#F4F1EA`, climb `#C08552`, distance `#6FA9D8`, done `#5F9B6E`, flame `#D9733B`.
- Deep links: Switchback `apex://trailwords`, Week Ring `apex://goal`, Live Activity `apex://log`.
- Copy has no em dashes (house style uses `·`).

## Review Focus

1. **Midnight rollover:** at local midnight the Switchback widget must show the new day's photo as "open", not yesterday's "solved". Timeline entries sit at local midnights (Task 2 test).
2. **Offline / photo not saved yet:** the widget shows the place name on a dark background (Task 3 test: missing file → `photo: null`).
3. **Hike longer than the trail or off a known trail:** the bar is capped at full and shows "5.6 of 5.4 mi". No trail or `distance_m` of 0 means no bar (Task 5 test).
4. **Sunset passed or polar night:** no sunset line, never a negative countdown (Task 4/5 tests).
5. **An old build without the native support:** the sync modules return quietly, as `lib/weekWidgetSync.ts` does now (Task 3/6 tests mock a missing module).

---

### Task 1: Goat mood images

**Files:**
- Create: `scripts/widgets/export-goat.mjs`, `assets/widgets/goat-proud.png`, `assets/widgets/goat-ready.png`, `assets/widgets/goat-nudge.png`
- Create: `lib/widgetImages.ts`
- Test: `tests/widget-images.test.ts`

**Interfaces:**
- Produces: `ensureWidgetImage(name: string, source: number | string): Promise<string | null>`, which copies a bundled asset (module id) or downloads a URL into `widgetsDirectory/<name>` once and returns the file URI, or null on failure. Also `widgetImagePath(name: string): string | null`.

- [ ] Step 1: Write a script that renders the goat from `components/opening/Goat.tsx`'s shapes (static pose, no animation) to 3 PNGs at 240×240 with a transparent background. Proud: the scarf raised and eyes as arcs. Ready: the default pose. Nudge: the head tilted and one ear down. Run it and look at the PNGs.
- [ ] Step 2: Test: `ensureWidgetImage` returns null when `widgetsDirectory` is undefined (module missing); copies once and returns the same URI on a second call; returns null when the download throws.
- [ ] Step 3: Implement with `expo-file-system` (`File`/`Directory` API of SDK 57) and `Asset.fromModule` for bundled files.
- [ ] Step 4: `npx jest tests/widget-images.test.ts --forceExit`. Expect a PASS.
- [ ] Step 5: Commit "Widgets: goat mood images and a shared image helper".

### Task 2: Switchback widget props (pure)

**Files:**
- Create: `lib/switchbackWidget.ts`
- Test: `tests/switchback-widget.test.ts`

**Interfaces:**
- Consumes: `LANDMARK_PHOTOS`, `hashDate` (lib/daily/random), `dateKey` (lib/daily/date), `visibleStreak`, `GameRecord` (lib/daily/record).
- Produces:
  - `landmarkFor(day: string): LandmarkPhoto` (the same pick as `TrailWordsCard`; move the existing function here and import it there).
  - `SwitchbackWidgetProps = { day: string; place: string; photo: string | null; solved: boolean; time: string | null; streak: number }`
  - `switchbackTimeline(record: GameRecord, now: Date, photoFor: (day: string) => string | null): { date: Date; props: SwitchbackWidgetProps }[]`. That's 7 entries: now, then each of the next 6 local midnights.

- [ ] Step 1: Tests:
  - entry 0 for a day solved in 17 s gives `{ solved: true, time: '0:17' }`;
  - entry 1's date is the next local midnight, and it has `solved: false, time: null`, the next day's place, and `streak` equal to `visibleStreak(record, nextDay)`;
  - `landmarkFor('2026-12-20')` equals what `TrailWordsCard` showed before the move;
  - `photo` is whatever `photoFor` returns, including null.
- [ ] Step 2: Run them. Expect a FAIL.
- [ ] Step 3: Implement. `time` uses the existing Switchback time format from `lib/trailwords/result.ts`.
- [ ] Step 4: Run the tests plus the whole suite. Expect a PASS.
- [ ] Step 5: Commit.

### Task 3: Switchback widget layout, config and sync

**Files:**
- Create: `widgets/Switchback.tsx`, `lib/switchbackWidgetSync.ts`
- Modify: `app.json` (expo-widgets `widgets[]`: add `Switchback`, displayName "Switchback", description "Today's trail puzzle on a new landmark photo.", families `systemSmall`, `systemMedium`, `accessoryRectangular`), `app/_layout.tsx` (start the sync next to `startWeekWidgetSync`)
- Test: `tests/switchback-widget-sync.test.ts`

**Interfaces:**
- Consumes: Task 1 `ensureWidgetImage`, Task 2 `switchbackTimeline`, `useDailyStore`.
- Produces: `startSwitchbackWidgetSync(): () => void`.

- [ ] Step 1: Tests (mock `expo-widgets` and the image helper):
  - it pushes a 7-entry timeline on start;
  - it pushes again when `games.trailwords` changes;
  - it doesn't push when nothing changed;
  - it is a no-op when `ExpoWidgets` is missing;
  - it saves photos for today plus 6 days as `sb-<day>.jpg` and deletes `sb-*` files older than today.
- [ ] Step 2: Run them. Expect a FAIL.
- [ ] Step 3: Implement the sync, modeled on `lib/weekWidgetSync.ts` (it also pushes when the app goes to the background).
- [ ] Step 4: Layout:
  - **Small:** the photo full-bleed with a dark gradient at the bottom, "SWITCHBACK" (11 pt semibold), then "Solved in 0:17" or "Today's puzzle", and the place name in muted text. The flame and streak go top-right when above 0.
  - **Medium:** the same, plus a right column with "Find 6 trail words" when open, or the time and streak when solved.
  - **Rectangular:** text only: "Switchback · Solved 0:17" / "Switchback · New puzzle" plus the place.
  - **No photo:** the bg color with the place name.
  - Every size links to `apex://trailwords`.
- [ ] Step 5: Run the tests and typecheck (`npx tsc --noEmit`). Expect both to pass.
- [ ] Step 6: Commit.

### Task 4: Sunset on the phone (pure)

**Files:**
- Create: `lib/sun.ts`
- Test: `tests/sun.test.ts`

**Interfaces:**
- Produces: `sunsetAt(lat: number, lon: number, day: Date): Date | null` (NOAA solar formula, null for polar day or night).

- [ ] Step 1: Tests:
  - Yosemite Valley (37.7456, -119.5936) on 2026-12-20 gives a sunset within ±10 min of 2026-12-21T00:46Z;
  - Denver (39.7392, -104.9903) on 2026-06-21 gives a sunset within ±10 min of 2026-06-22T02:31Z;
  - (78, 15) on 2026-12-20 gives null.
- [ ] Step 2: Run them. Expect a FAIL. Step 3: implement. Step 4: run them. Expect a PASS. Step 5: commit.

### Task 5: Live Activity props with progress and sunset (pure)

**Files:**
- Modify: `lib/liveActivityPlan.ts` (`ActivityProps`, `activityProps`, `shouldPush`)
- Test: `tests/live-activity.test.ts` (extend it)

**Interfaces:**
- Consumes: Task 4 `sunsetAt`.
- Produces: `activityProps(hike, trail: { name: string; distanceM: number | null; gainM: number | null } | null, start: { lat: number; lon: number } | null, now: number): ActivityProps`. It adds these fields:
  - `progress: number | null` (0–1, capped);
  - `ofMiles: string | null` ("5.4");
  - `climbLeftFt: string | null` ("1,240", "0" once past it);
  - `sunsetAt: number | null` (epoch ms, set only when 0 < sunset − now ≤ 3 h).

- [ ] Step 1: Tests:
  - 3.4 km on an 8.7 km trail gives `progress ≈ 0.391, ofMiles: '5.4'`;
  - 9 km on 8.7 km gives `progress: 1`;
  - `distanceM` 0 or a null trail gives `progress: null, ofMiles: null`;
  - gain unknown gives `climbLeftFt: null`;
  - sunset 4 h away gives null, 1 h away gives the epoch ms, already passed gives null;
  - `shouldPush` returns true when `sunsetAt` goes from null to set.
- [ ] Step 2: Run them. Expect a FAIL. Step 3: implement. Update the caller in `lib/liveActivity.ts` to pass the cached trail's `distance_m`/`elevation_gain_m` and the hike's first point. Step 4: run the whole suite. Expect a PASS. Step 5: commit.

### Task 6: Live Activity layout

**Files:**
- Modify: `widgets/HikeActivity.tsx` (the props type mirrors Task 5)

- [ ] Step 1: Banner: today's row, then when `progress` is set, a full-width bar (distance blue on muted track) with "2.10 of 5.4 mi" on the left and "1,240 ft to climb" on the right. Then, when `sunsetAt` is set: `Image sun.horizon.fill` and "Sunset in" plus a `Text date dateStyle="timer"` counting down.
- [ ] Step 2: Dynamic Island: compact trailing stays the clock. Expanded bottom: the bar and the sunset line. Minimal: unchanged.
- [ ] Step 3: Typecheck. Then check it in the iOS Simulator by recording a fake hike on a known trail: banner, compact and expanded, light and dark. Screenshot each.
- [ ] Step 4: Commit.

### Task 7: Week Ring mood, deadline and friend line

**Files:**
- Modify: `lib/weekWidget.ts`, `lib/weekWidgetSync.ts`, `widgets/WeekRing.tsx`, `app.json` (WeekRing families add `systemMedium`)
- Test: `tests/week-widget.test.ts` (create; covers the pure parts)

**Interfaces:**
- Consumes: Task 1 images (`goat-proud.png`, `goat-ready.png`, `goat-nudge.png` in `widgetsDirectory`).
- Produces: `WeekWidgetProps` gains `mood: 'proud' | 'ready' | 'nudge'`, `line: string`, `goat: string | null` (file URI), `friend: string | null`. `weekWidgetTimeline` returns an entry for now, then one for each local midnight to next Monday (inclusive).

- [ ] Step 1: Tests (week starts Monday):
  - goal met gives `proud`, with line "Goal met · 3 wk streak" (or "Goal met" when the streak is 0);
  - Saturday with 2 of 10 mi gives `nudge`, line "8 mi left · 2 days";
  - Thursday with 0 hikes gives `nudge`;
  - Tuesday with 3 of 10 mi gives `ready`, line "7 mi to go · 6 days";
  - Sunday says "1 day";
  - the friend line is built from the newest feed post by someone else in the last 7 days as "Maya · Mist Trail · 4.1 mi" (first name only, trail cut to 22 chars with "…"), and is null when there's none.
- [ ] Step 2: Run them. Expect a FAIL. Step 3: implement. The sync reads the newest post from the React Query feed cache (`feedKey(uid)` from `hooks/useFeed.ts`) and also pushes when that cache changes. Step 4: run them. Expect a PASS.
- [ ] Step 5: Layout:
  - **Small:** the ring stays, the goat (44 pt) sits bottom-left, and `line` replaces "of 10 mi · 1 hike".
  - **Medium:** the ring on the left. On the right, the goat, `line`, and below a divider the friend line with `figure.hiking`.
  - **Lock Screen circular:** unchanged.
- [ ] Step 6: Typecheck and run the whole suite. Check it in the Simulator: small and medium, each mood, light and dark. Screenshot.
- [ ] Step 7: Commit.

### Task 8: Ship check (no publishing)

- [ ] Step 1: On a Simulator build of the 1.0.4 native code (`v1.0.4` tag), load this branch's JS and confirm the Week Ring small and the Live Activity pick up the new layouts without a native rebuild. Write the result in the PR.
- [ ] Step 2: Open a PR to main with screenshots. Publishing an OTA (cherry-picked onto the release line) and the 1.0.5 build each wait for the owner's yes.
