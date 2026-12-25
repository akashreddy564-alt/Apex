# Apex Clubs: roadmap and tracker

Launch target: **Monday, January 4, 2027**. Started December 25, 2026. Branch `feat/clubs`. Update this file at the end of each work session.

Companion files: [ARCHITECTURE.md](ARCHITECTURE.md) (database, data flow, privacy), [INTEGRATIONS.md](INTEGRATIONS.md) (what each platform allows, approvals, costs).

## What we're building

Keep tracking your hikes however you like. Apex brings your hiking community together. A club gets a page with its totals, board and trails. Members join from a link in any browser, bring in hikes they've already done, and choose what the club sees.

## Assessment

About 60% of what Clubs needs already existed and is reused as it is:

- **Reused:** accounts and sign-in, profiles and usernames, terms and the 13+ check, hike logs, 69,724 catalog trails and trail search, blocking and reporting, storage, the site's Next.js app and visual identity.
- **Not reused: `groups`.** Groups are friend groups: 50 people, instant join, alerts, and everything visible to everyone in them. Released app versions rely on that. Clubs need roles, approval, consent and privacy, so they have their own tables.
- **New:** clubs, consent, imports, web sign-in, and every signed-in page on the site.

### Assumptions in the brief that turned out wrong

1. **Strava can't be connected for clubs.** Its API agreement only lets a person's data be shown to that same person, leaderboards included. People can still upload their own Strava export.
2. **Garmin's starter access has no history.** It would bring in new hikes only, needs an application, and has no published cost or waiting time. It can't be promised for launch.
3. **AllTrails has no bulk export that we could find.** Someone with hundreds of AllTrails hikes downloads them one at a time. This is the largest risk to the "bring your whole history" promise.
4. **Apple Health needs a new App Store build.** It can't ship in an over-the-air update.
5. **An import can't be allowed to look like hiking today.** Weekly boards, alerts and invites all key on a recorded path, so imports carry none and are hidden from friends.
6. **The iPhone app keeps its own copy of hikes.** An import undone on the web can stay on a phone that already downloaded it, until an app update handles it.
7. **New tables are open by default on the live database**, although `docs/supabase-grants.md` says otherwise. Every new object revokes access itself.

## Plan

Order follows dependencies. Dates are targets.

| # | Workstream | Priority | Needs | Done when | Status |
|---|---|---|---|---|---|
| 1 | Imports in the database (066) | P0 | – | 529 hikes import once, twice changes nothing, undo removes only them, boards and alerts unchanged | Built, tested locally |
| 2 | Clubs in the database (067) | P0 | 1 | Roles, invites, approval, consent, boards; no route or time of day ever reaches a club | Built, tested locally |
| 3 | File reading in the browser | P0 | – | GPX, TCX, ZIP; bad files don't stop good ones; nothing invented | Built, tested |
| 4 | Web sign-in and account | P0 | – | Same account as the app; an invite stays on screen throughout | Built, tested locally with a stand-in server |
| 5 | Club pages: page, create, manage, join | P0 | 2, 4 | Works at 390, 820 and 1440 px; every state designed | Built, checked in a browser |
| 6 | Import flow, my hikes, settings | P0 | 1, 3, 4 | Progress, partial success, carry on, undo, history | Built, checked in a browser |
| 7 | Outings (068): leader closes a hike, members confirm by link | P0 | 2, 4 | One hike per person per outing; measured beats confirmed; confirming works in a browser | Not started. Dec 27–28 |
| 8 | Funnel counts without personal data | P0 | 5, 6 | Joined, imported, shared: counts only, no location, no names | Not started. Dec 28 |
| 9 | Privacy page and terms for imports and clubs | P0 | – | Says what clubs see and what's kept | Not started. Dec 28 |
| 10 | App update: undone imports, club link | P0 | 1 | An undone import disappears from the phone | Not started. Dec 29 |
| 11 | Go live, then test on production | P0 | 1–10, owner | Scenarios A–J pass on the live site | Dec 30–Jan 2 |
| 12 | Club search visibility, share cards, weekly recap | P1 | 11 | | After launch |
| 13 | FIT files (Garmin's and Strava's bulk downloads) | P2 in the brief; suggest P1 | 3 | | Opens whole-account Garmin history without any approval |
| 14 | Apple Health, Garmin connection | P1 | Store build, Garmin approval | | After launch |
| 15 | Challenges, community maps, demo pages | P1 | 11 | Demo pages labelled, not indexed, no real organization implied | After launch |

### Risks

| Risk | What we do |
|---|---|
| Emailed sign-in codes don't arrive (no custom email sender yet) | Owner sets up the sender by Dec 29; Google sign-in works without it |
| Someone who signed up with Apple's hidden email makes a second account on the web | Set up Apple web sign-in before launch, or tell them so on the sign-in form |
| Clubs start with nobody sharing | Sharing is asked while joining, and a new club opens on three clear steps |
| Big clubs load slowly | Measured with 250,000 hikes: the slowest page query took 0.95 s. Add saved totals if real use passes that |
| People in a tiny club guess who a nameless member is | Said plainly before they choose; visitors only see totals from five or more people |

## Go live (each step needs the owner's yes)

1. Back up. Run 066, then 067, then `supabase/checks/migration_status.sql`. Both only add things. **If 063 goes live, run 065 again straight after it.**
2. Publish the app update from step 10 for 1.0.4 and 1.0.5.
3. Merge to `main`. **That publishes the site.**
4. Run scenarios A–J on the live site with test accounts.

To go back: revert the site. The new tables can stay; nothing else reads them.

## Decisions made

1. Imported hikes are ordinary hikes, hidden from friends, with no recorded path. The simplified track sits in a table only its owner can read.
2. A hike that matches no trail gets a private trail of its own, by name only.
3. A club sees a hike only through `club_hikes`, which is filled from the member's choices.
4. Hikes show up in a club a day later unless the member picks otherwise. Clubs see the day, never the time.
5. Hikes typed in by hand and hikes without a date never count for a club.
6. Files are read on the person's own device. The original file is never uploaded.
7. Sharing has three choices, and none is picked for you: with my name, without my name, nothing for now.
8. A club's web address can't change. Private clubs and invite pages stay out of search engines.
9. Outings will count hikes and trails. Distance and climb boards only use measured hikes.
10. Accounts that use Apple sign-in are deleted in the iPhone app, because Apple requires a step the site can't do.

## Tests

Run on December 25, 2026, on this branch with main merged. See **Latest results** below.

- Database: `supabase/tests/run.sh` replays every migration on a throwaway database, runs the new ones twice, then runs the tests.
- File reading: `lib/clubsImport.test.ts`, inside `npm test`.
- Browser: `KEEP=1 supabase/tests/run.sh dev_seed.sql`, then `node supabase/tests/dev-server.mjs`, then `npm run dev` in `site/` with `site/.env.local` pointing at `http://localhost:54399`.

### Latest results

RESULTS_HERE

### Scenarios

| | Scenario | State |
|---|---|---|
| A | Hiker with 529 hikes | Pass locally: imported, cut off at 150, carried on, exactly 529 |
| B | Club president | Create, invite, QR code, approve, cover photo: pass locally. Outings not built |
| C | Garmin user | GPX and TCX files: pass. FIT not built |
| D | Android user | Pass at phone size in a desktop browser. Not tried on a real Android phone |
| E | Casual hiker confirms an outing | Not built (068) |
| F | Privacy-conscious user | Pass in database tests: nameless and nothing-shared members never appear |
| G | Existing Apex user | Migrations only add. App tests pass. Not tried on a phone |
| H | New, empty club | Pass locally |
| I | Same hike twice | Pass in database tests |
| J | Returning member | Pass locally: signs in and lands back on the same page |

## Known issues

- Undoing an import on the web can leave copies on a phone that already downloaded them (step 10).
- Garmin's in-browser export steps come from general knowledge; Garmin's own help page wasn't found.
- Google sign-in on the web hasn't been tried: it needs the redirect address below.
- `docs/supabase-grants.md` is wrong about default access.

## Waiting on the owner

See [INTEGRATIONS.md](INTEGRATIONS.md#what-the-owner-needs-to-get) for each step.

## Next

Outings (068), then the funnel counts, privacy page and app update.
