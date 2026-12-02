<div align="center">

# Apex

**Record your hikes, rank them against each other, and climb with your friends.**

[![Website](https://img.shields.io/badge/web-hikeapex.com-8B5E34?style=flat-square)](https://hikeapex.com)
[![Expo](https://img.shields.io/badge/Expo-SDK%2057-0C0E0D?style=flat-square)](https://docs.expo.dev/versions/v57.0.0/)
[![Supabase](https://img.shields.io/badge/Supabase-PostGIS%20%2B%20Auth-3ECF8E?style=flat-square)](https://supabase.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-6B7280?style=flat-square)](./LICENSE)

Apex tracks a hike's route, distance, and climb with the screen off and no signal, then asks a few quick this-or-that questions to slot it into your personal ranking (no star ratings). Finish a hike to watch a 3D flyover of your route over real terrain, share your week, play the daily **Summit** mountain guess, and compete with friends or verified school and company boards.

</div>

| Log & Summit Register | Trail Detail & Elevation | Curated Trail Catalog | Weekly Goal & Streak |
| :---: | :---: | :---: | :---: |
| <img src="docs/screens/03-log-light.png" width="190" alt="Apex Log tab with contour lines, weekly climb odometer, and summit register" /> | <img src="docs/screens/22-trail-angels-landing-dark.png" width="190" alt="Angels Landing trail page with interactive elevation profile and route map" /> | <img src="docs/screens/04-trails-light.png" width="190" alt="Apex curated trail catalog" /> | <img src="docs/screens/06-goal-dark.png" width="190" alt="Weekly climbing goal and streak" /> |

> All 46 dark & light route captures at `390×844` live in [`docs/screens/`](docs/screens/index.html). Landing site is live at **[hikeapex.com](https://hikeapex.com)**.

## Status (2026-11-28)

Feature-complete for the iOS App Store launch. `npm run typecheck`, all `lib/` Node tests, and all `tests/` Jest suites pass cleanly. Remaining steps are the final on-device phone pass, `eas build --platform ios --profile production`, and App Store Connect submission (see [`docs/RELEASING.md`](docs/RELEASING.md) and [`docs/app-store-listing.md`](docs/app-store-listing.md)).

| Area | Status |
|------|--------|
| Recording (background GPS, climb, pause & finish, Live Activity) | Built, final phone pass |
| Trail catalog (23 curated offline + state-level PostGIS search) | Built |
| Ranking (bucket + binary insert, 0–10.00 score, no star ratings) | Built |
| Opening screen, light/dark contour themes, Liquid Glass tab bar | Built |
| Accounts, Sign in with Apple (+ token revocation), profiles & avatars | Built (`001`–`035`) |
| Friends, follows, feed, likes, comments, ranking-first social | Built |
| Groups, friends leaderboard, verified school & company boards | Built (`org-verify`) |
| Habit loops (streak, `WeekRing` widget, goal dial, daily Summit, challenges) | Built |
| 3D route flyover & video share | Built, final phone pass |
| Safety (terms agreement, report & block, account deletion) | Built |
| Landing site (`site/`) with `/privacy`, `/terms`, `/support` | Live at [hikeapex.com](https://hikeapex.com) |

## Stack

- **App:** Expo SDK 57 · React Native 0.86 · `expo-router` (typed routes) · NativeWind v4 · Reanimated · Gesture Handler · Skia
- **State & Data:** TanStack Query (persisted) · Zustand
- **Backend:** Supabase (Postgres + PostGIS, Auth with Sign in with Apple / magic link / OTP / App Review password, Storage, Edge Functions `org-verify` & `apple-token`)
- **Maps & Widgets:** Mapbox GL JS (3D WebView flyover) · `expo-widgets` (`WeekRing`, `HikeActivity`)
- **Web:** Next.js 16 landing site in [`site/`](site/) on Vercel

## Run

```bash
git clone https://github.com/akashreddy564-alt/Apex.git
cd Apex
npm install
npm run web      # http://127.0.0.1:43127
```

On a phone, build the dev client in the cloud (`npm run build:dev`) and run `npm start`. See [`docs/RELEASING.md`](docs/RELEASING.md).

### Supabase

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_MAPBOX_TOKEN=your-mapbox-token
```

Without these, Apex runs locally on-device: trails, logs, and rankings stay local, and Home/Social prompt for an account.

With Supabase configured, run every migration in [`supabase/migrations/`](supabase/migrations/) (`001`–`035` and `037`) in order, then run [`supabase/checks/migration_status.sql`](supabase/checks/migration_status.sql) (all 40 checks should return `true`). See [`docs/social-setup.md`](docs/social-setup.md) and [`docs/security.md`](docs/security.md).

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm test            # Node tests for lib/ & apple-token, then Jest (47 suites, 220 tests)
```

UI changes are verified on web at `390×844` (and can be re-captured into `docs/screens/` via [`scripts/capture-screens.mjs`](scripts/capture-screens.mjs)).

## Layout

```text
app/                 # Expo Router screens: (tabs), trail, flyover, summit, challenge, friend, group, org, post…
components/          # UI modules: feed, groups, social, trail, ranking, flyover, opening, habit, motion…
hooks/               # TanStack Query data hooks and device hooks (GPS, notifications, widgets)
lib/                 # Pure domain logic (tested with node --test), Supabase clients, sync
stores/              # Zustand caches (trails, rankings, goal, settings)
widgets/             # iOS WidgetKit & Live Activity definitions (WeekRing, HikeActivity)
data/                # Bundled curated trail catalog & opening-screen peaks
supabase/            # Migrations (001–035), checks, seeds, Edge Functions (org-verify, apple-token)
site/                # Next.js 16 landing page (hikeapex.com)
docs/                # Setup, security, App Store listing, releasing, and 390×844 screen captures
ARCHITECTURE.md      # Architecture map, ranking flow, and catalog pipeline
```

## License

MIT. See [LICENSE](./LICENSE).
