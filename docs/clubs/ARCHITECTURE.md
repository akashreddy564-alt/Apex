# Clubs: how it works

## The pieces

```
Browser                                         Supabase
-------                                         --------
files -> worker reads and measures them
      -> match_hikes (25 at a time) ----------> nearby catalog trails, same-day hikes already in Apex
      -> person reviews and chooses
      -> import_hikes (50 at a time) ---------> hike_logs      hidden, no recorded path
                                                hike_sources   simplified track, owner only
                                                import_batches what "undo" takes back
                                                   |
                                                   | triggers, using what the member agreed to
                                                   v
club page <- club_page, club_board <----------- club_hikes     day, distance, climb, trail id
```

The site talks to Supabase directly with the public key and the person's own session. There is no server of our own in between, so **every rule lives in the database**.

## Tables

066, imports:

| Table | Holds | Who can read it |
|---|---|---|
| `import_batches` | One row per import | Its owner |
| `hike_sources` | Platform, fingerprint, start and end, simplified track (160 points at most) | Its owner |

067, clubs:

| Table | Holds | Who can read it |
|---|---|---|
| `clubs` | Name, address, region, pictures, public or private, how people join | Nobody directly |
| `club_members` | Who is in, and their role: owner, admin or member | Nobody directly |
| `club_invites` | Codes, expiry, uses | Nobody directly |
| `club_requests` | People asking to join | Nobody directly |
| `club_shares` | What each member agreed to share | Its owner |
| `club_hike_opt_outs` | Single hikes kept out | Its owner |
| `club_hikes` | The hikes a club may count | Nobody directly |

"Nobody directly" means access is revoked and row security is on. Those tables are reached only through functions that check the caller.

## Privacy rules

- `club_hikes` is the only thing club pages read. No agreement, no row. It has no route, start point or way back to one.
- A row appears at midnight in the club's time zone, one day later at the earliest (`shows_at`). That's the calendar day after, so a hike that ends late at night can show soon after midnight; people who want longer can pick 3 or 7 days. The comparison with last month also ends on whole days. Anything that moved with the clock would give away the hour of a hike.
- Changing what you share, leaving, deleting a hike or marking it "keep out" rewrites or removes rows straight away.
- Members see names only for people who share with their name. Others add to totals a calendar month at a time, only in months when at least three of them recorded or imported a hike, and never to weeks. So no two totals differ by one nameless person. Their trails are never counted or listed.
- A hike hidden from the feed in the app counts, but the club isn't told its trail.
- Visitors to a public club see totals rounded to two figures, only about hikes measured by people who share with their name, and only when at least five of them contributed. A stretch is left out when subtracting any stretch that starts later (week, month or year) would leave one to four people. They see the 12-week chart only when time, cut at every start shown on the page, has nobody or at least five people in each piece. Then nothing worked out from the figures is about fewer than five. A trail needs three people.
- A private club shows its name, region and how to join.
- Admins see every member, also ones who blocked them. Otherwise blocking would be a way not to be removed.
- Phones don't read imports: `hike_logs_api` and `trails_api` leave them out until an app update can handle them.
- Imports have `recorded_path` null and `hidden` true. Weekly boards, alerts, invites and feeds all need a recorded path or an unhidden hike, so an import can't reach them.

## Duplicates

1. The same file twice: the fingerprint is unique per person, so the second is skipped.
2. The same hike from two apps: an overlap in time marks it as already in Apex, and it starts unticked.
3. A retry after a lost connection: the same batch and fingerprints are sent again, so nothing doubles.

## Limits

25 hikes per match, 50 per import call, 10,000 imported hikes per account, 5,000 members per club. In the browser: 60 MB per file, 300 MB per ZIP, 400 MB unpacked, 12,000 files, 400,000 points. Sizes are read from the ZIP's list before anything is unpacked.

## Speed

Measured locally with 250,000 club hikes (500 people with 500 each): club page this month 68 ms, all time 1.0 to 1.4 s, slowest board 1 to 2.7 s, a visitor's all-time page 1.7 to 2.8 s. That's close to the visitor limit, so save all-time totals before a club gets that big. The live limit is 3 s for visitors and 8 s for signed-in people.

## Outings (068)

An owner or admin adds a hike the club has done, from their own measured hike or typed in. Members tap "I was there" on the club page or from a link. The link works for 30 days, and also lets people join the club, like an invite.

| Table | Holds | Who can read it |
|---|---|---|
| `club_outings` | Name, day, distance, climb, catalog trail, whether it was measured, its link | Nobody directly |
| `club_outing_people` | Who confirmed | Nobody directly |

Each number has one meaning:

- **Club hikes:** hikes the club ran.
- **Times:** people times club hikes.
- **Route distance:** each club hike's length once, however many came.
- **Member distance:** what members measured themselves. This is the "Hiked" total.

Where a hike comes from, and what it counts for in a club:

| Kind | Hikes and trails | Distance and climb |
|---|---|---|
| Recorded in Apex | Yes | Yes |
| Imported file with times | Yes, if they share imports | Yes |
| Confirmed on a club hike | Yes | No |
| Typed in by hand, no date, or a planned route | No | No |

Rules:

- One hike per person per club hike. Confirming twice changes nothing.
- A measured hike wins. If someone's own hike from that day (until 4 the next morning) counts in the club, the confirmation adds nothing. Delete that hike, or keep it out of clubs, and the confirmation counts again. This also holds when both are saved at the same moment.
- Names follow what each person shares with the club. Everyone else is only in the number that came.
- A name shows on a club hike as soon as someone confirms, whatever delay they chose for their own hikes. The page says so before they tap.
- Confirmations never help reach a "three people" or "five people" rule. They have no distance, so the total would be the few who measured.
- A confirmation counts as the person shares: with their name, without it (the three-person month rule), or not at all.
- Someone who leaves keeps it in their own history; the club stops counting it. Deleting the club hike or the club removes it for everyone.
- A leader's private trail is never shown. The day, distance and climb of the hike they picked are.
- Nothing is written to `hike_logs`, so phones, feeds, weekly boards and alerts don't change.
- Visitors to a public club see no single club hikes. Without an account, a link shows the hike and the club's name, never people.

## Counting steps on the website (069)

`web_steps` holds one number per day, step and kind of page (invite, club hike link, club page, other). Nobody can read it from the site.

- **What is sent:** two words, the step and the kind of page. Never an account, a visitor id, a club, a code, a hike or a place. The request leaves out the person's sign-in.
- **What stays on the device:** which steps were counted today, and the day this browser first joined a club. Both are in the browser's local storage and are never sent.
- **What a number means:** browsers, at most once a day per step and kind of page. Not people. Clearing the browser counts again.
- **Where it counts:** hikeapex.com and a local copy with the local server. Previews of the site don't.
- **Trust:** anyone can call the function, so a determined person could push a number up. Only the owner's report uses them.

Two read-only reports in `supabase/checks`, for the SQL editor:

| File | Answers |
|---|---|
| `club_funnel.sql` | Opened, joined, signed up, imported, came back; new accounts, activated and active people, active clubs |
| `club_growth.sql` | Each club: members, how many came by link, how many were new to Apex, whether it's active |

Percentages divide website counts by website counts, and accounts by accounts, never one by the other. The accounts half shows how things are now: people who left or deleted their account are gone from it.

- **Active club:** at least five people with a hike in it over the last four full weeks, with hikes in at least three of those weeks. Clubs under four weeks old are counted apart.
- **Activated person:** has a hike counted in a club, or has ranked a trail.
- **Active person:** hiked, imported, confirmed a club hike, ranked a trail or joined a club in that time. Opening a page isn't enough.
- **Import finished:** at least one hike was saved or was already here. **Failed:** no hike in the files, none could be saved, or saving stopped on an error. Pressing Stop is neither. One person can have both in a day.
