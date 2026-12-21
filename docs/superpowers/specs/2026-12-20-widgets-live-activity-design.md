# Widgets and Live Activity that earn a glance

Date: 2026-12-20. Status: draft for the owner's approval.

## Why

The Week Ring widget and the hike Live Activity work, but they look the same every
day and say little, so nobody looks at them. The owner wants them to do two jobs at once:
impress App Store editors (a featuring nomination for Jan 12, 2027 is in) and be
genuinely useful to hikers. The pattern the best apps use is content that changes
(Duolingo's moody mascot, photo widgets like Locket), a goal with a deadline
(Strava, Apple Fitness), and route progress rather than just a timer (AllTrails, Komoot).

## Goals

1. **Switchback widget (new).** Today's landmark photo full-bleed, with puzzle state
   on top: "Today's Switchback" / "Solved in 0:17" / "Streak 5". Tap opens the puzzle.
   It changes every day.
2. **Week Ring, upgraded.** The goat mascot shows a mood that follows the weekly goal
   and the day: proud (goal met), ready (on track), nudging (behind, few days left).
   It shows one line of the deadline: "1 hike left · 2 days". The medium size adds
   your latest friend hike: "Maya · Mist Trail · 4.1 mi".
3. **Live Activity, upgraded.** When the hike is on a known trail: a progress bar
   ("2.1 of 5.4 mi"), feet still to climb when known, and "Sunset in 1h 12m".
   This is useful for safety and good to look at.

## Non-goals and anti-goals

- No fake urgency and no extra notifications. The widget nudges; it never pings.
- Nothing in a widget needs the network to render. Images are saved on the phone ahead of time.
- No friend photos or maps in someone else's widget. Names, the trail and miles only.
- No interactive widget buttons this round.
- No Android widgets.

## Constraints found

- **Widget layouts are sent from the app's JavaScript** (`expo-widgets` 57.0.28 takes
  the layout function at runtime). So changes to the *existing* Week Ring and
  Live Activity can reach build 20 by OTA. A *new* widget kind (Switchback) is native
  config in app.json, so it needs the 1.0.5 store build. This must be confirmed on a
  real device before an OTA is published.
- **Images in widgets** must be files in the shared `widgetsDirectory`. The app saves
  them there: today's and the next 6 days' Switchback photos (the photo for a date is
  fixed: `hashDate('trailwords-photo:' + date)` over `LANDMARK_PHOTOS`). It also saves
  the goat's mood pictures as PNGs. The goat is an RN SVG today and can't draw inside a widget.
- **iOS budgets widget reloads.** We push a 7-day timeline at once (the photo for
  each day is known in advance) and reload only when the state changes, as Week Ring does now.
- **Trail progress uses the trail's `distance_m`.** Loops and out-and-backs are both
  "distance walked of trail length", capped at the end. Off-trail or unknown trail: no bar,
  the same as today.
- **Sunset is computed on the phone** from the hike's start location and date (a standard
  solar formula). It needs no network and is shown only when sunset is under 3 hours away.

## Approaches considered

- **A. Extend what's there with expo-widgets (picked).** The same tooling and the same
  sync code as Week Ring and HikeActivity. The existing widgets update by OTA, the new
  one ships in 1.0.5.
- **B. Rewrite the widgets in native SwiftUI.** More control and richer animation, but
  everything waits for a store build, and it means two codebases to keep working.
- **C. Only polish the visuals.** Fast, but it misses why people would look at the
  widgets: content that changes and a deadline.

## Sizes

| Widget | Sizes |
|---|---|
| Switchback | Small, Medium, Lock Screen rectangular |
| Week Ring | Small, Medium (adds the friend line), Lock Screen circular (as now) |
| Live Activity | Lock Screen banner, Dynamic Island (compact: progress %, expanded: all) |

## Left to the builder

The exact layout and type within the brand colors already used. The goat's mood art
as 3 PNGs exported from the existing SVG. Copy for the moods. Tests for the pure parts:
the props builders, the mood rules, progress and the sunset calculation.

## How we check

Typecheck and tests. The widgets are checked in the iOS Simulator (every size, light
and dark) before any OTA or build. The owner's phone pass waits for the plan's one
phone check.
