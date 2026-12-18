# Switchback celebration

**Why:** finishing Switchback should feel rewarding, show how you did against everyone today, and make sharing the obvious next tap.

**Not doing:** names or ranks in the average, confetti on later visits, new native packages (it has to ship over the air).

## What happens

1. The last word lights up with the success haptic. About half a second later a dimmed layer opens, confetti bursts up from the bottom in the word colors (always the brighter dark-theme versions, since the screen behind is dimmed), and the results card springs up.
2. The card shows the puzzle number, your time, how you compare with today's average, your streak, then Share to feed, Send (a picture of the card) and Done.
3. After Done, and on any later visit that day, the same card sits at the top of the screen above the solved board. No confetti.

- Reduce Motion: no confetti, the card fades in.
- Past grids: confetti and your time. No average, streak or feed post.
- Slower than average: no scolding line. The two bars show it.
- Signed out, offline, or nobody else has finished yet: the card shows time and streak only.

## Approaches for the average

| | Trade-off |
|---|---|
| **Everyone who finishes (picked by Akash, 2026-12-12)** | Fair number. Needs a new private table. |
| Only times shared to the feed | No new table, but mostly fast players and often too few. |

## How

- `051_switchback_average.sql`: table `switchback_finishes` (one row per person per day, readable by no one but its owner). `switchback_finish(day, secs)` saves the first finish and returns the day's average in seconds, or null while you're the only finisher. No other minimum (Akash, 2026-12-12). Each time counts as at most 30 minutes, so a phone left open can't wreck the average.
- `useSwitchbackAverage` calls it when today is solved, including on later visits, so a finish made offline still counts.
- `components/trailwords/Confetti.tsx`: plain Reanimated views driven by one clock on the UI thread.
- `components/trailwords/ResultsCard.tsx`: the card, used in the celebration and on the screen. `Celebration.tsx`: the layer around it.

## Release order

1. Privacy page line: the site deploys from `main`, so it needs its own change there, live before step 2.
2. Migration 051 (owner's yes). Never run anywhere yet: check `switchback_finish` and the security advisors after applying.
3. OTA update from this branch, which is based on 657d61b (owner's yes). If it goes out before 051, the card just has no average.

Check on a phone before step 3: Send from inside the celebration makes a picture, the haptic lands with the last word, and the confetti is smooth.
