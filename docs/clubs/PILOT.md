# Apex Clubs pilot: decisions and progress

Branch `feat/clubs-pilot` (worktree `.claude/worktrees/clubs`), cut from `feat/clubs` with `main` (54a11bb) merged in. Local only. Nothing here has been pushed, deployed or run on a real database.

To pick this up again: read this file, then `git status` and `git diff feat/clubs`.

## Decisions

1. **The Dec 26 clubs build is replaced, not extended.** Migrations 066–068 never ran on a real database. They let people join instantly from a link, showed a private club's name to anyone, put members' names on boards and kept a thinned track of each import. The new brief rules out all four. The originals are still on `feat/clubs`. Kept from that build: the file reader, the page design, the local test database and the stand-in server.
2. **New migrations start at 074.** 070 and 071 are live, 072 and 073 belong to other branches. 074 refuses to run if 067 is found.
3. **Everything is off by default.** One row in `apex_private.features` turns clubs and imports on for the whole database, and the site has its own switch. Leaving, withdrawing and deleting your own data still work while it's off.
4. **A link only asks.** Invites are stored as digests, always expire, and make a pending request. An admin has to approve. Before that a person sees a request number, not the club's name.
5. **Nobody sees who is in a club** except its owner and admins. No roster, names, board or votes.
6. **The owner can't be replaced without agreeing.** Handing over needs the other person to accept. If the owner deletes their account, the club is archived and everyone loses access.
7. **Imports have their own private table.** No track, no times of day, no `hike_logs` or `trails` rows, so importing reaches no feed, board, streak or phone sync. The one way out is deliberate: **Rank** in the app's My hikes, on an import whose trail you picked. It says first that followers can see your ranking, then logs one past hike with the day, distance and climb, and never posts it. Boards and notices skip it, since it has no recorded track, and followers can't read the hike itself. It does count in your own totals in the app, like any past hike you add. The file never leaves the browser.
8. **Feedback is published from weekly snapshots**, with at least five people, and replaced only when three or more answers changed. If someone in a snapshot withdraws or leaves, it's hidden straight away. Recomputing live would show what that person said.
9. **Distances are metres with two decimals.** Whole metres would move a 2.5-mile, 500-foot route out of Moderate.
10. **Launchpad isn't used**, as decided on Dec 25.

## Baseline before this work (Dec 31, 2026)

| Check | Result |
|---|---|
| Database tests | 7 of 7 files pass |
| Logic tests | 1,002 of 1,002 |
| App screen tests | 633 of 633 |
| Typecheck, app and site | Pass |
| Site lint | 27 errors, 10 warnings already there |

Limits on this Mac: no Docker or Supabase CLI, so the database is a throwaway Postgres
with real roles and a small stand-in for Supabase's API. No iOS simulator runtime, and about 5.8 GB free, so native screens are checked with Jest and the web build.

## Progress (Dec 31, 2026)

| Phase | Built | Tested | Not done |
|---|---|---|---|
| 1 Database, membership, trust | Yes, 074 | Database tests, including two people acting at once | Never run on real Supabase |
| 2 Web | Yes | Real browser at 320, 390, 820 and 1360 wide, with axe, and with the server down | Real email, Google and Apple sign-in |
| 3 Imports and outings | Yes, 076 and 077 | Parser and database tests, full browser run | A real export from any provider: see [IMPORTS.md](IMPORTS.md) |
| 4 Rankings and discovery | Yes, 075 and 078, web and app | The same cases run through the app's rules and the database | |
| 5 Planning and iPhone | Yes | Jest, and the app in a browser at 390 x 844 | Any iPhone or simulator. Universal links |

Last run of everything: 10 database test files, 1,040 logic tests, 655 app tests, app and site typecheck, site build, 26 + 9 website browser checks, 16 app browser checks, 12 pages at double text size and 4 checks with the server stopped and started again all pass. Site lint shows the same 37 problems as before this work.

Measured on the demo club with the database on this Mac, so only a sign that nothing is badly slow: club home 3 to 7 ms, finding a route 51 ms, list of outings 2 ms, My hikes 10 ms.

## What the Dec 26 build had that this doesn't

Joining at once from a link, public club pages, members' names on a club board, sharing your hikes with a club, and club pictures. The brief rules them out. They're still on `feat/clubs`.

## How it fits together

- **Website.** Pages call the database from the site's server with the signed-in person's own session, kept in a cookie page scripts can't read. `site/lib/clubCalls.ts` lists the only functions it may call. Each checks who is asking and their place in that club. There is no service key anywhere.
- **App.** `hooks/useClubs.ts` calls the same functions. Club data stays in memory, is asked for again when a screen or the app comes back, and is taken down if that fails. It asks even when the phone thinks it's offline, so old pages never linger. Leaving, or being told no, drops every club page opened before. Changes are sent now or not at all.
- **Shared rules.** `lib/clubs/*` are copies of files in `site/lib`, since the site is built alone. `lib/clubsShared.test.ts` fails if they drift. Ranking filters: `lib/boardFilter.ts`, run through the same cases as the database in `lib/fixtures/board-filters.json`.
- **Imports.** The file is read in the browser. Only a name, day, distance, climb, provider and a fingerprint are sent.

| Who | Can |
|---|---|
| Signed out, or not in the club | Nothing, and the same answer whether or not the club exists |
| Waiting | See and withdraw their request |
| Member | Routes, outings, answers, shared shortlists, their own saves and searches |
| Leader | And routes, outings, leader notes, shortlists. Reads notes sent to them only |
| Admin | And people, requests, invites, settings |
| Owner | And admins, handing over, closing the club |

Other docs: [CHECKLIST.md](CHECKLIST.md) (every requirement and what covers it), [DEMO.md](DEMO.md), [RELEASE.md](RELEASE.md), [IMPORTS.md](IMPORTS.md).
