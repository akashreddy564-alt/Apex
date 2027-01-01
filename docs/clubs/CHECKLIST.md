# The brief, line by line

**Yes** means a test or a browser check covers it. **Phone** means it's built but only seen in a browser. **You** means it needs the owner. Database tests are in `supabase/tests`, website checks in `site/e2e`, app tests in `tests` and `lib`.

## 1. Database, membership, trust

| Asked for | State | Where |
|---|---|---|
| Separate from casual groups, one sign-in, no forced move | Yes | 074. Casual codes still work and never lead into a club: `club_people_test` |
| One owner, handover only if the other person agrees, several roles | Yes | `club_people_test`, `club_races_test` |
| Owner deletes their account: club archived, nobody gets in | Yes | `club_people_test`, `club_races_test` |
| Invites expire, can be turned off, are stored as digests, and only ask | Yes | `club_people_test`, `clubs.mjs` |
| Removed people need a fresh yes | Yes | `club_people_test` |
| Limits on how often, and a small record of admin actions | Yes | 074, 076, 077 |
| Direct tables, functions and other clubs' ids refused | Yes | `club_people_test`, `club_hikes_test`, real database roles |
| Access lost in an already open session | Yes | `clubs.mjs`, `app.mjs` |
| Two people acting at once | Yes | `club_races_test` |
| Editing a route never changes a past outing | Yes | `club_hikes_test` |
| 250 members, pages, made-up clubs and people | Yes | `club_find_test`, `dev_seed.sql` |
| No member directory | Yes | Names only to the owner and admins |
| On a real Supabase project | You | Never run there |

## 2. Website

| Asked for | State | Where |
|---|---|---|
| Every route in the brief, plus sign-out, download and delete | Yes | `clubs.mjs` |
| Invite kept through sign-in and out of the address | Yes | `clubs.mjs` |
| Same answer for a private club and a made-up one | Yes | `clubs.mjs` |
| Nothing cached or shared between two people. Back shows nothing after signing out | Yes | `clubs.mjs` |
| Sessions renew, run out, or are refused when faked | Yes | `states.mjs` |
| Offline, failed, switched off, pending, empty, removed | Yes | `states.mjs`, `clubs.mjs`, `outage.mjs` |
| 320, 390, 820 and 1360 wide, keyboard, contrast and labels | Yes | `clubs.mjs`, with axe |
| Text twice as large | Yes | `bigtext.mjs` |
| Real email codes, Google, Apple | You | [RELEASE.md](RELEASE.md). Only a stand-in was used |

## 3. Imports and outings

| Asked for | State | Where |
|---|---|---|
| GPX 1.0 and 1.1, prefixes, tracks or plans, gaps, missing heights or times | Yes | `lib/clubsImport.test.ts`, made-up files |
| Hostile, huge and broken files refused. Can be cancelled | Yes | `clubsImport.test.ts`, `states.mjs` |
| The file never leaves the browser, and no track is kept | Yes | `clubs.mjs`, `imports_test` |
| Repeats and likely copies pointed out | Yes | `imports_test`, `clubs.mjs`, `club_races_test` |
| Private: no feed, board, notice or club total | Yes | `imports_test` |
| Link a trail later | Yes | My hikes on the website, `imports_test` |
| Rank a linked import once, told what's shared first | Phone | `imports_test` proves what it reaches: no board, notice or post, and followers see only the trail's place in the ranking. The button itself is tested with stand-ins |
| AllTrails, Garmin, Gaia GPS, HiiKER, Strava files | You | All five pending a real file: [IMPORTS.md](IMPORTS.md) |
| A leader's corrections can't single out one member's answer | Yes | `club_figures_test` |
| Draft, publish, close, cancel, correct | Yes | `club_hikes_test`, `clubs.mjs` |
| Answer, change, take back. One each, older copy never wins | Yes | `club_hikes_test`, `clubs.mjs`, `tests/clubs.test.tsx` |
| 1 outing, 5 route miles, 12 full, 1 partial, 62 participant-miles | Yes | `club_hikes_test` |
| 4, 5 and 6 answers, differences, withdrawing, leaving | Yes | `club_hikes_test` |
| Clock changes and clubs a day apart | Yes | `club_hikes_test` |
| Private note to the leader only, can be reported or removed | Yes | `club_hikes_test`, `clubs.mjs` |

## 4. Rankings and finding a hike

| Asked for | State | Where |
|---|---|---|
| Filters on my, friends' and groups' rankings | Yes | `boards_test`, `lib/boardFilter.test.ts` share one set of cases |
| 21st overall is first once filtered, and scores never change | Yes | `boards_test`, `clubs.mjs` |
| Effort exactly at, under and over each cut | Yes | `lib/fixtures/effort-cuts.json`, run by the app and the database |
| "#2 of 3 moderate hikes" after ranking, opens that list, still saves | Yes | `tests/pairwise-orphan.test.tsx` |
| Group favorite and Top trails agree | Yes | Both need three others besides you: `boards_test` |
| Loop, one way, there and back. Unknown is "Not rated" | Yes | `boardFilter.test.ts`, `lib/wholeHikes.test.ts` |
| Leaders asked to look again when many disagree with a description | Yes | `lib/clubsWeb.test.ts`, `tests/clubs.test.tsx`. Changes nothing by itself |
| Editable search, saved presets, hard limits, "Needs confirmation" | Yes | `club_find_test`, `clubs.mjs` |
| Not in my log, worth repeating, least recently led, with reasons | Yes | `club_find_test` |
| Distance from a place, called straight line | Yes | `club_find_test` |
| Scenery | Left out | There's no reliable data for it, which the brief allows |

## 5. Planning, app, quality

| Asked for | State | Where |
|---|---|---|
| "Wednesday social" finds the short loop, never the long one | Yes | `club_find_test`, `clubs.mjs`, `app.mjs` |
| Compare, shortlist, plan without retyping, reuse without old answers | Yes | `clubs.mjs` |
| Copy a summary for the club's own email | Yes | `clubsWeb.test.ts` |
| App: clubs, routes, outings, answers, imports, rankings, finding | Phone | `tests/clubs.test.tsx`, `app.mjs` at 390 x 844 |
| Nothing about a club saved on the phone, dropped on leaving or losing signal | Yes | `tests/clubs.test.tsx`, `app.mjs`, `outage.mjs` |
| Sign-in goes back to the club link | Phone | `app.mjs`. Opening Apex from closed hasn't been tried |
| `https` links that open the app | You | Needs Apple setup and a new build: [RELEASE.md](RELEASE.md) |
| Answer in under 30 seconds, close in under two minutes | Not measured | No person has timed it |
| Existing app, groups, feed, sync, export and delete still pass | Yes | Full suites |
| Off by default, with a switch in the database | Yes | `club_people_test`, `states.mjs` |
| iPhone or simulator, VoiceOver, larger text in the app | You | The list at the end of [RELEASE.md](RELEASE.md) |
