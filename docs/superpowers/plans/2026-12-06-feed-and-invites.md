# Feed like Beli/Strava, Trail Words posts, invite rewards

Owner asked 2026-12-06: all four feed ideas, and invite rewards (unlocks at milestones, counted when the friend logs a first hike).

## What exists today

- `posts` (011): one per hike, made only when a hike is **ranked** (`pushPost` from `useTrailComparison`), and only if hiked in the last 7 days (`shouldPost`). `bucket` is `not null`, so an unranked hike can't post.
- Feed (`feed_posts`, 026): friends and followers (`sees_posts`), newest first.
- Daily game results (034 `daily_results`): `game in ('summit')`, shared on purpose, shown as a "Summit today" card. Trail Words isn't in it.
- Invite: QR and "Share invite link" on Add friends. The link is the app's own URL (`/friend/<id>`). It only works when the app is already installed, and nothing records who invited whom.
- Maps: trail maps are Skia line drawings with no basemap. The only real map is the flyover (Mapbox GL in a WebView, `satellite-v9`), and it is free for everyone.

## Part A: feed

A1. **Every hike posts.** `posts.bucket`, `score` and `bucket_size` become nullable. A hike posts when the ranking flow ends, whether you ranked it or skipped, never the moment it's saved (no unranked post seconds before its rank). `sendPost` stops dropping unranked hikes (`if (!ranking) return true`). The feed card shows unranked hikes without a score pill. Posts only notify tagged companions (026), so more posts don't mean more pushes.
A2. **"Hide from feed"** on each hike in Hike details (`hike_logs.hidden`). Hidden: no post, or its post is removed. Only the post: leaderboards, streaks and your friend-page hike list still count it.
A3. **Past hikes post too**, labelled "logged a past hike · Mar 3". The 7-day window goes; old hikes sort by when they were logged, not hiked. A batch from the backlog sheet is **one** post ("logged 12 past hikes", with the top few trails), so friends' feeds don't flood.
A4. **Trail Words results** go through the same path as Summit's: the `daily_results.game` check allows `'trailwords'`, a `seconds` column is added (with its column grant), and `guesses` becomes nullable with its check relaxed. There's a "Share to feed" button on the finished screen, and the feed shows it like the "Summit today" card.
A5. **Find friends at sign-up**: the last onboarding step suggests people from your verified school or company, plus "Invite friends", which opens the invite share. Contact matching is left out on purpose (see Questions).

Migration `038_feed_everything.sql`: A1–A4 schema, `feed_posts` returns nullable ranking fields and a batch count. The owner runs it **before** the JS update ships, and the app's post parser must accept null bucket/score (old installs get those rows too).

## Part B: invite rewards

B1. **Invite link that survives install**: `https://<site>/i/<inviter id>` on the website (the id, since usernames can change). The page has an **Open in Apex** button (`apex://friend/<id>`) and the App Store button. Real universal links (tap the link and the app opens) need `associatedDomains`, which isn't in app.json: that's a native change, so it needs a new store build.
B2. **"Who invited you?"** step in onboarding, filled from the link if it was opened, or a username search. It's a choice, not required. It writes `invites(inviter, invitee, created_at)`, once per invitee, never yourself, and only within 14 days of the account being made.
B3. **An invite counts only after the friend's first recorded hike** (a GPS track with real distance, not a typed-in past hike), set by a trigger on `hike_logs`, so a fake account can't unlock anything in seconds. The inviter's count is read from the server, never from the phone. Rewards are cosmetic, so that's enough.
B4. **Rewards** (milestones, read from `my_invite_count()`):
   - 1 friend: **Topo flyovers** (Mapbox Outdoors style).
   - 3 friends: **Dusk and Night flyovers** (Mapbox Standard, light preset).
   - 5 friends: **Trail Words archive** (play any past day).
   - Both sides: whoever joins through you gets a "Trail buddy" badge, and you're made friends automatically.
B5. **Progress card** on Add friends: "2 of 3 friends hiked · next: Dusk flyovers", with the share button.

## Order and checks

A1–A3, then A4, then B1–B5, then A5 (it uses B's invite share). Each part: migration, then app, then typecheck, node tests, jest, and web at 390×844. The owner runs migrations and approves each publish. Native changes: none planned (no new native modules), so all of this can ship as instant updates once the migration is applied.

Work goes on its own branch from main, not `fix/phone-notes-dec6` (that one holds the photo fix and stays publishable alone).

## Questions for the owner

1. Contact matching (Beli's growth trick) needs phone numbers, which Apex doesn't collect; Sign in with Apple often hides email. Leave it out for now?
2. Rewards ladder above: OK, or swap one?
3. Should a ranked post keep the score from when it was posted (today's rule), or update live?
4. Invite links: "Open in Apex" button now (instant update), or real tap-to-open links (next store build)?

## Owner's answers (2026-12-06)

1. Contacts: **add phone numbers.** That's Part C, built last: it needs `expo-contacts` (native, so a new store build), phone sign-up/verification through an SMS provider (Twilio or similar; the owner sets up the account and keys, and it costs per text), and a privacy policy update. Contacts are matched on the server by hashed phone numbers; numbers are never shown to other people.
2. Rewards ladder: **keep it** as in B4.
3. Post score: **frozen at posting** (today's rule). Ranking later fills in an unranked post's bucket and score once; it never rewrites a ranked one.
4. Invite links: **"Open in Apex" button** on the site page (instant update). Tap-to-open links can come with Part C's store build.
