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
6. **The iPhone app isn't ready for hundreds of extra hikes.** It reads all hikes in one go and keeps its own copy, so a big import could push real hikes out, and an undone one would stay on the phone. For now imports show on the web only (066 keeps them out of what phones read).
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
| 7 | Outings (068): leader closes a hike, members confirm by link | P0 | 2, 4 | One hike per person per outing; measured beats confirmed; confirming works in a browser | Built, tested locally. Ranking the trail on the web isn't built |
| 8 | Funnel counts without personal data | P0 | 5, 6 | Joined, imported, came back: counts only, no location, no names | Built (069), tested locally |
| 9 | Privacy page and terms for imports and clubs | P0 | – | Says what clubs see and what's kept, the daily step counts, and the two notes the browser keeps for them | Written and checked against the code, not reviewed by a lawyer |
| 10 | App update: read imports in pages, drop undone ones, link to clubs | P1 | 1 | Imports show on the phone, and an undone one disappears. No longer blocks launch | Not started |
| 10b | Redesign of the club pages: park-poster look from each club's own numbers | P0 | 1–8 | Looked at on phone, tablet and desktop: member, leader, visitor, new club, cover photo, long name, reduced motion | Built, waiting for the owner to look |
| 11 | Go live, then test on production | P0 | 1–9, owner | Scenarios A–J pass on the live site | Dec 30–Jan 2 |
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
| Big clubs load slowly | Measured with 250,000 hikes: a month's page takes 0.07 s, all time 1 to 3 s. Save the all-time totals once a club passes about 50,000 hikes |
| People in a tiny club guess who a nameless member is | Nameless hikes only count in months when three such people measured one; visitors get rounded totals from five or more named people, never nameless ones. Said plainly before they choose |

## Go live (each step needs the owner's yes)

067, 068 and 069 only add things. **066 also changes three things released phones use on every sync:** the views `hike_logs_api` and `trails_api` (they now leave imports out) and `can_read_trail` (friends can't read imported trails). Their live versions matched the ones 066 was copied from on December 26, 2026. 063 to 065 are already live.

1. Back up. Check again that the live views still match: run `pg_get_viewdef` on both and compare with `supabase/checks/066_put_phone_views_back.sql`.
2. Run 066. **Straight away, open the app on a phone, pull to refresh, and check hikes, trails and a friend's profile.** Do this on 1.0.4 and 1.0.5. Stop here if anything is missing.
3. Run 067, 068 and 069, then `supabase/checks/migration_status.sql`.
4. Set the "Last updated" date on the privacy page and terms to that day, then merge to `main`. **That publishes the site.**
5. Run scenarios A to J on the live site with test accounts. Then run `supabase/checks/club_funnel.sql` and check each step went up, including Google sign-in from Safari on an iPhone, which may drop a count as the page leaves.

To go back:

- **Phones stop syncing after 066:** run `supabase/checks/066_put_phone_views_back.sql`. Tested locally: it restores both views exactly. Phones then read imports too, so take the import page down first if anyone has imported.
- **The site is wrong:** revert the merge. Leave the new tables: the phone views read `hike_sources`, so it can't be dropped while they do.

## Decisions made

1. Imported hikes are ordinary hikes, hidden from friends, with no recorded path. The simplified track sits in a table only its owner can read.
2. A hike that matches no trail gets a private trail of its own, by name only.
3. A club sees a hike only through `club_hikes`, which is filled from the member's choices.
4. Hikes show up in a club at midnight, the next day at the earliest. Showing them sooner would tell the club what time someone was out.
5. Hikes typed in by hand and hikes without a date never count for a club.
6. Files are read on the person's own device. The original file is never uploaded.
7. Sharing has three choices, and none is picked for you: with my name, without my name, nothing for now.
8. A club's web address can't change. Private clubs and invite pages stay out of search engines.
9. Without-a-name hikes join the totals a month at a time, in months when three or more such people recorded or imported a hike, because the total minus the board would otherwise be one person.
10. Visitors see rounded totals, and no all-time total when it would give away one person's older hikes.
11. A hike hidden from the feed in the app stays off a club's latest hikes, but still counts.
12. A confirmed club hike counts as a hike and a trail. Distance and climb only come from measured hikes, so nobody gets the leader's miles.
13. A club hike's link also lets people join, like an invite. Otherwise a newcomer would need two links.
14. Confirmations live in their own table, not in `hike_logs`, so released phones never see them.
15. Steps are counted as daily totals in our own database, with no visitor id and no outside analytics company.
16. The terms version is now 2026-12-26 in the app and on the site. Someone who agreed to older terms agrees again (one checkbox) the next time they use a signed-in page on the website, before any club or import. The app doesn't ask, and has neither feature yet. Released apps keep writing the old version, so people who sign up there are asked once on the web too.
17. Accounts that use Apple sign-in are deleted in the iPhone app, because Apple requires a step the site can't do.

## Tests

Run on December 25 and 26, 2026, on this branch with main merged. See **Latest results** below.

- Database: `supabase/tests/run.sh` replays every migration on a throwaway database, runs the new ones twice, then runs the tests.
- File reading: `lib/clubsImport.test.ts`, inside `npm test`.
- Browser: `KEEP=1 supabase/tests/run.sh dev_seed.sql`, then `node supabase/tests/dev-server.mjs`, then `npm run dev` in `site/` with `site/.env.local` pointing at `http://localhost:54399`.

### Latest results

| Check | Result |
|---|---|
| Migrations 001 to 069 on a fresh database, 066 to 069 twice | Pass |
| Database tests: base, clubs, imports, outings, step counts | Pass |
| Both reports with 250,000 hikes in one club | About 1 s |
| Confirming and saving a recording at the same moment, either first | Pass: one measured hike |
| Logic tests | 989 of 989 |
| App screen tests | 611 of 611 |
| Typecheck: app and site; lint on new site files; site production build | Pass |
| Browser at 390, 820, 1280 and 1440 px, against the local server | Pass |
| Independent security review | 15 findings, all fixed or listed under known issues |
| Automatic review of the commits | 16 findings: 14 fixed, 2 accepted (the next-day delay, and watching totals day by day) |
| GitHub's checks on a clean copy, without the site's packages | Typecheck and clubs tests pass. The repo has no lint step |

Not run: anything on the live database, a real phone, a screen reader, or two people leaving at the same moment (fixed by reading the code, not reproduced).

### Scenarios

| | Scenario | State |
|---|---|---|
| A | Hiker with 529 hikes | Pass locally on the current code: 529 in, club choice saved after a failed try, same file again adds 0 |
| B | Club president | Create, invite, QR code, approve, cover photo, add a club hike, send its link, close and delete it: pass locally |
| C | Garmin user | GPX and TCX files: pass. FIT not built |
| D | Android user | Pass at phone size in a desktop browser. Not tried on a real Android phone |
| E | Casual hiker confirms an outing | Partial. Confirming passes locally: a newcomer opens the link, signs in, joins and is counted. Ranking the trail isn't on the web, so an Android user can't do it |
| F | Privacy-conscious user | Pass in database tests: nameless and nothing-shared members never appear |
| G | Existing Apex user | App tests pass. 066 changes two views phones read, so a phone check right after it is part of going live. Not tried yet |
| H | New, empty club | Pass locally |
| I | Same hike twice | Pass in database tests |
| J | Returning member | Pass locally: signs in and lands back on the same page |

## Known issues

- Imported hikes aren't in the app's GPX and CSV download, because phones don't read them. The privacy page says so. Add a download on the web, or include them in step 10.
- The website asks people to agree to changed terms. The app can't yet, so step 10 has to ask before it shows clubs.
- A club can't be reported from its page. The terms give the support email.
- Step counts are per browser. Opening a link inside a chat app and joining in Safari looks like two people, one of whom never joined.
- Someone who asks to join and is let in later counts as asked, not joined, and never as coming back. New clubs start that way, so "joined from a club page" will look low. `club_growth.sql` has the real member numbers.
- A member who opens their own club's invite counts as opened, and as joined if they press Join again. Read the invite rate as roughly right.
- Nothing counts trail rankings, integrations, challenges or recaps on the web, because those aren't there yet. Rankings made in the app are in the report.
- Trails can't be ranked on the web yet, so someone who confirms a hike can only rank it in the iPhone app.
- Confirmed hikes don't show in the iPhone app until it's updated (step 10).
- A leader can't edit a club hike, only delete it and add it again.
- Two club hikes on one day: one recording that day replaces both confirmations, so a hike is missed rather than counted twice.
- Confirming is someone's word. Only admins can add club hikes, and each counts once per person.
- Club hikes can't be announced ahead of time. The brief's "publish group outings" isn't built.
- Imported hikes don't show in the iPhone app yet (step 10).
- The public page of a small club may have no 12-week chart: one lone hiker in any week hides it from visitors. Members always see it.
- A member who writes down the totals every day can see how much a nameless hike added, but not whose of at least three it was.
- A new nameless member who shares their whole past can move the club's totals on that day. Someone who knows they just joined could tell.
- Sunday's hikes show on Monday, when "This week" has already started over. Consider "last 7 days" instead.
- Pictures of a club that disappears with a deleted account can be left in storage. `supabase/checks/unused_club_images.sql` lists them.
- Garmin's in-browser export steps come from general knowledge; Garmin's own help page wasn't found.
- Google sign-in on the web hasn't been tried: it needs the redirect address below.
- `docs/supabase-grants.md` is wrong about default access.

## Waiting on the owner

See [INTEGRATIONS.md](INTEGRATIONS.md#what-the-owner-needs-to-get) for each step.

## Next

Going live (step 11), once the owner says yes and has done the setup in INTEGRATIONS.md. The app update (step 10) can follow.
