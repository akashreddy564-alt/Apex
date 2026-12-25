# Clubs: platforms, approvals and costs

Researched December 25, 2026. Terms and prices change; check again before relying on them.

## What each platform allows

| Platform | Today | Connection | Source |
|---|---|---|---|
| AllTrails | GPX, one hike at a time from the website | No public access found | Third-party guides ([1](https://epicefforts.com/blogs/devices/alltrails-export-gpx), [2](https://gpxanalyzer.com/guides/export-gpx-strava-komoot-alltrails.html)) |
| Strava | The account ZIP, uploaded by the person. Some hikes inside are FIT files we can't read yet | **No.** Data may only be shown to the person it belongs to | [API agreement](https://www.strava.com/legal/api), [export help](https://support.strava.com/hc/en-us/articles/216918437-Exporting-your-Data-and-Bulk-Export) |
| Garmin | GPX or TCX, one at a time | Possible after approval. Starter: new activities only, limited users. History needs Enterprise | [Program overview](https://developer.garmin.com/gc-developer-program/overview/) |
| Gaia GPS | One GPX with every track, which may include tracks others shared | None needed | [Export help](https://help.gaiagps.com/hc/en-us/articles/115003524687-Export-Data-as-GPX-KML-or-GeoJSON-from-gaiagps-com) |
| HiiKER | GPX from the More menu | None needed | [Export help](https://support.hiiker.app/article/download-trail-gpx-files/) |
| Apple Health | Not yet | Needs an App Store build. Health data can't be used for ads or data mining. Whether other hiking apps save routes there is not confirmed | App Review Guideline 5.1.3 |

**Not confirmed:** Garmin Connect's export steps (written from general knowledge), Garmin's cost, waiting time and data-sharing rules. Third-party reports disagree on whether applications are paused.

We don't scrape, ask for other services' passwords, or use undocumented access. Nothing on the site offers a connection that doesn't exist.

## What the owner needs to get

| What | Why | By |
|---|---|---|
| Supabase, Authentication, URL settings: allow `https://www.hikeapex.com/**` | Google sign-in on the site | Dec 29 |
| A custom email sender, with `{{ .Token }}` in the sign-in email (see `docs/social-setup.md`) | Emailed codes. Without it, delivery is heavily limited | Dec 29 |
| Apple Services ID for web sign-in, then `NEXT_PUBLIC_APPLE_SIGN_IN=1` on Vercel | People who hid their email from Apple would otherwise make a second account | Dec 29 |
| Check the Supabase and Vercel plans | The database is at 232 MB of the free plan's 500 MB. Vercel's free plan is for non-commercial use | Dec 29 |
| Garmin developer application (Starter) | New hikes arriving by themselves later. Not needed for launch | Any time |

## Monthly cost estimate

Assumes 40 hikes per person at about 5 KB each (a simplified track is 2.6 KB), one or two emails per person per month, and the figures below. Photos, maps and Apple's yearly fee are not included. These are estimates, not quotes.

| People | Added data | Supabase | Vercel | Email | Total |
|---|---|---|---|---|---|
| 100 | 20 MB | $25 | $20 | $0 | about $45 |
| 1,000 | 200 MB | $25 | $20 | $20 | about $65 |
| 10,000 | 2 GB | $30 (Small) | $20 | $20 | about $70 |
| 50,000 | 10 GB | $75 (Medium) | $20 plus traffic | $35 | about $130 to $180 |

Prices used:

- [Supabase](https://supabase.com/pricing): Pro $25, with $10 of compute, 8 GB of database, 250 GB of traffic and 100,000 monthly people included; [compute](https://supabase.com/docs/guides/platform/compute-and-disk) Small about $15, Medium about $60.
- [Vercel](https://vercel.com/docs/pricing): Pro $20 with one seat and $20 of usage; its [terms](https://vercel.com/legal/terms) limit Hobby to non-commercial use.
- [Resend](https://resend.com/pricing), as an example sender: free for 3,000 a month and 100 a day; $20 for 50,000; its docs list $35 for 100,000.
