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
- Members see names only for people who share with their name. Others add to totals a calendar month at a time, only in months when at least three of them were out, and never to weeks. So no two totals differ by one nameless person. Their trails are never counted or listed.
- A hike hidden from the feed in the app counts, but the club isn't told its trail.
- Visitors to a public club see totals rounded to two figures, only about people who share with their name, and only when at least five of them contributed. A stretch is left out when subtracting any stretch that starts later (week, month or year) would leave one to four people. They see the 12-week chart only when time, cut at every start shown on the page, has nobody or at least five people in each piece. Then nothing worked out from the figures is about fewer than five. A trail needs three people.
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

## Outings, planned for 068

A leader closes an outing; members confirm from a link. Each number has one meaning:

- **Club outings:** hikes the club ran.
- **Participations:** people times outings.
- **Member miles:** everyone's distance added up.
- **Route distance:** the length of the route, counted once.

One hike per person per outing. If someone also recorded or imported it, the measured hike wins. A leader's private trail is never shared: each person gets their own, by name.
