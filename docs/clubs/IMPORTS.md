# Hikes from other apps

People download a file themselves and choose it on the website. Nothing syncs, and Apex never signs in to another app.

**No provider has been tried with a real export yet.** The tests use files made up to match each format. That proves the reader works on those files, not that a provider's current export does.

| Provider | Format | Steps shown to people | Real file |
|---|---|---|---|
| AllTrails | GPX, one hike at a time | Need checking in a real account | Pending |
| Garmin Connect | GPX or TCX, one at a time | Need checking in a real account | Pending |
| Gaia GPS | GPX, many tracks in one file | Link to Gaia's help page is shown | Pending |
| Strava | ZIP of the whole account | Link to Strava's help page is shown | Pending |
| HiiKER | GPX | Link to HiiKER's help page is shown | Pending |
| Another app or watch | GPX, TCX, or a ZIP of them | General | Pending |

To check one: export a hike of your own, run the demo, import it, and compare name, day, distance and climb with the other app. Then change Pending to the date. Don't add the file to this repository.

**Reads:** GPX 1.0 and 1.1, TCX, gzipped files, and ZIPs of those. **Can't read:** FIT. It says how many there were.

**Limits:** 60 MB a file, 400 MB unpacked, 12,000 items in a ZIP, 2,000 files at once, 5,000 tracks and 400,000 points a file.

**What it won't guess:** a file with no heights has no climb, a file with no times has no day, and a planned route is never counted as a hike.
