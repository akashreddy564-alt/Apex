# Try the made-up club

Everyone and everything in it is invented. It runs on this Mac only.

```bash
scripts/clubs-demo.sh app
```

Leave out `app` for just the website. Ctrl-C stops it. Each start makes the club afresh. Sign-in codes aren't emailed: open `http://localhost:54399/dev/code?email=member@demo.test`.

Accounts, all `@demo.test`: `owner`, `admin`, `leader`, `member`, `asked` (waiting to get in), `removed`, `fresh` (no profile yet), `other` (a different club).

## Five minutes on the website

1. Sign in as `member` at http://localhost:3055/clubs and open Lantern Hill Walkers.
2. Find a hike, then **Wednesday social**. It asks for 4 to 5 miles at a social pace. Kettle Short Loop (4.5 mi, 500 ft) is there. Kettle Long Loop with the Ridge, in the same park, isn't: it's 8.6 miles and vigorous.
3. Back home, **I went on this hike** on the last outing. Three taps.
4. My hikes, then import a GPX of your own. It stays in your browser until you choose what to save.
5. Rankings. Filter to Moderate: places are counted again, scores stay the same.
6. Sign in as `leader` in a private window. Close New Year warm-up, then compare three routes and plan the next outing.
7. Sign in as `owner`. People shows who's waiting. Make an invite, and open it as `fresh`.
8. Sign in as `removed` and open the club's address. There's nothing to see.

## On the app

The browser version of the app isn't signed in by the website. Use Profile, then sign in with email and the code. Or run the checks, which sign in for you (from a fresh start of the demo):

```bash
CHROMIUM="$(ls -d ~/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | tail -1)" node site/e2e/app.mjs
```

`site/e2e/bigtext.mjs` checks the website at double text size. `site/e2e/outage.mjs` runs the same way, last: it stops the demo's server mid-visit, then starts it again.

- `/social`, then Clubs
- `/clubs/lantern-hill-walkers`, `/find` and `/outings` under it
- `/my-hikes`
- `/log?view=rankings`, then Effort and distance

Alert boxes (leave, close an outing, take an answer back, rank an import) don't appear in the browser version. They need a phone.

## What it looks like

All from the made-up club, in a browser (not an iPhone).

**Club home, website**

![Club home on the website](screens/1-club-home-web.png)

**Comparing routes, website**

![Three routes side by side](screens/2-compare-web.png)

**After the hike, app**

![Answering after a hike in the app](screens/3-after-the-hike-app.png)
