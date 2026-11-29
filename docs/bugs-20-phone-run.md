# Bugs from the 20-phone test run

Run 46225722137 on `feat/feedback-3`, 2026-11-29. 20 testers (10 iPhone/iPad on iOS 18, 10 Android 10–15 phones and a tablet), 14 languages, 192 reports, $5.46. Builds had no Supabase or Mapbox keys, so the app ran in its on-this-phone mode (no sign-in, friends or maps).

Full reports and screenshots: `/Users/akash/apex-testers/runs/46225722137/` (`SUMMARY.md`, and `<persona>/results/<persona>/report.md` with numbered screenshots).

Phones counts are how many of the 20 testers hit it.

---

## A. Fixed in d97f8e5 (pushed; not yet confirmed on devices)

| # | Bug | Phones | Fix |
|---|---|---|---|
| A1 | Primary buttons invisible but tappable: onboarding Continue / Not sure yet / Not now, rating Done, Turn on, tour Next / Start exploring (white on white) | 18 | `PressScale` lost NativeWind's `cssInterop` wrapper, which dropped its `style` on device builds |
| A2 | Onboarding distance choices: radio circle under the text, no card, half the screen empty | 8 | Same cause (A1) |
| A3 | Interest and goal chips have no pill, selected chip disappears, 3,000 ft chip "missing" | 10 | Same cause (A1) |
| A4 | Rating screen shows only "7–10 / 4–7 / 0–4", no Loved / Fine / Didn't like words | 7 | Same cause (A1) |
| A5 | Summit card on Home spills over the Popular trails cards and under the tab bar | 7 | Same cause (A1): the card lost its height and clipping |
| A6 | Account step shows "or with email" with nothing under it, Google button unstyled | 13 | Sign-up step is left out when Apex has no account server; Google button styled via A1 |
| A7 | Screen readers reach Home's buttons behind onboarding | 5 | `accessibilityViewIsModal` (iOS) and hiding the app underneath (Android) |
| A8 | Log a past hike: keyboard covers the trail-name and notes fields | 4 | Sheet lifts above the keyboard |
| A9 | Log a past hike sheet is see-through, page text shows behind it | 5 | Sheet made more solid |
| A10 | Skip on the last onboarding question past the end | (found while fixing) | Skip on the last question finishes |

**To confirm:** a 4-phone rerun (about $1.20) or open onboarding, the rating screen and Home on your iPhone.

---

## B. Open bugs to fix

### Major

| # | Bug | Phones | Where | Notes |
|---|---|---|---|---|
| B1 | Location explainer (before the first recording): text overlaps, title missing, Continue / Not now hidden behind the tab bar, no scroll | 5 | Log → Slide to start | Needs a scroll view and bottom padding by `useTabBarInset` |
| B2 | Log tab: Slide-to-start bar covers the heatmap and the Summit Register card; content runs under the tab bar | 10 | Log | Bottom padding should cover slider + gap + tab bar on every platform; check Android |
| B3 | Slide to start does nothing and gives no message | 2 | Log | Likely location denied or unavailable on emulators; should explain why |
| B4 | Recording screen: GPS pill truncated, stats hidden behind the buttons, buttons over the Android nav bar, Elevation row cut off | 4 | Recording | Needs to fit small phones and large text |
| B5 | Status chip says "Paused" while "Which trail was this?" is open after Finish, and the clock keeps running | 3 | Finish hike | Confusing state; show "Finishing" |
| B6 | Finish sheet: "Keep recording" cut off by the Android nav bar | 1 | Recording | Bottom safe-area padding |
| B7 | Onboarding at the largest accessibility text sizes: headline wraps one word per line, about 5 scrolls to reach choices, top bar overlaps content | 3 | Onboarding | Scale the headline down at large Dynamic Type, keep the header compact |
| B8 | Onboarding at 1.3× font (small Android): choices clipped, header overlaps | 1 | Onboarding | Same area as B7 |
| B9 | Home "Start a hike" sub-line truncated; splash / peak-intro stats truncated ("WHITN…", "THOR…", "FITZ…") | 5 | Home, opening screen | Allow two lines or shrink at large text |
| B10 | A 1,500 ft climb is saved and shown as 1,499 ft (goal remaining 1,501) | 1 | Log past hike, Profile | `hike_logs.elevation_gain_m` is an integer; store a decimal or round displayed feet to 5 or 10 |
| B11 | Weekly climb stays 0 ft after logging a hike with no climb entered | 2 | Log | Probably right (no climb given), but say so: "Add climb to count it" |
| B12 | Opening photo (cover) screen: no visible close, Back on Android exits the app, shows at every launch | 3 | Opening screen | Add a tap-to-continue hint; make Back dismiss it |

### Minor

| # | Bug | Phones | Where |
|---|---|---|---|
| B13 | Touch targets under 44 pt / 48 dp: Search and Notifications (32×44), onboarding Skip (~30×18) and Back, "Not now", Settings gear, challenges row (32 high), difficulty bar segments (10 tall), Close | 18 | Everywhere; biggest wins are Home header icons, onboarding Skip/Back and the difficulty bar |
| B14 | Translucent bottom tab bar lets content show through its labels (Android / JS tab bar) | 3 | Home, Log |
| B15 | Settings: last row (Terms) sits under the home indicator / nav bar | 2 | Settings |
| B16 | Settings: score-style previews overlap | 1 | Settings |
| B17 | Privacy, Terms and Support open Chrome's first-run screen instead of an in-app page (Android) | 1 | Settings |
| B18 | Slide-to-start bar on the trail page sits on the home indicator and covers text | 1 | Trail detail |
| B19 | "Not now" on the account step needs two taps | 1 | Onboarding |
| B20 | Home tour swallows the first tap | 1 | Home tour |
| B21 | Peak card on the opening screen says "PEAK PEAK" | 1 | Opening screen |
| B22 | Tab icons are read out as SF Symbol names ("figure.hiking") to screen readers | 2 | Tab bar |
| B23 | Turkish locale uppercases English labels with dotted İ ("TRAİLS", "THİS WEEK") | 1 | Eyebrow labels | Use `toLocaleUpperCase('en-US')` or uppercase in the source text |
| B24 | Low-contrast small text on the opening photo screen | 1 | Opening screen |

### Not Apex

| # | Report | Notes |
|---|---|---|
| N1 | TypeToSiriWidgetExtension crash report at launch | A system extension on the simulator, not Apex |

---

## C. Product decisions (not bugs; choose before launch)

| # | Finding | Phones | Options |
|---|---|---|---|
| C1 | App is English only, with miles/feet and US dates, on 14 non-English phones; some system pieces (Apple button, tab labels) appear translated, so screens mix languages | 13 | Ship English-only for launch (common), or add localization (i18n library + strings, starting with Spanish) and a metric option |
| C2 | No right-to-left layout for Arabic (arrows, slider, progress bar not mirrored) | 2 | Only matters if you localize to Arabic/Hebrew |
| C3 | System dark mode ignored; Settings has only Light/Dark, no "System" | 6 | Add a System option (follow the phone) and make it the default |
| C4 | iPad runs Apex as a phone-sized window with black bars | 4 | Keep (`supportsTablet: false`, simplest) or support iPad layouts |
| C5 | Android tablet: phone-width column with black bars | 1 | Same as C4 for Android |

---

## Suggested order

1. Confirm A1–A10 on a device (one quick rerun or your phone).
2. B1, B2, B4 (recording flow on small phones), then B13 touch targets: these affect almost everyone.
3. B7–B9 large-text layout.
4. Decide C1 and C3; the rest can follow.
