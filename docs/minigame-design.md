# Ridge: a daily route puzzle

Apex is a hiking log and a pairwise ranking tool. The daily game has to pull people back on the days they do not hike, without turning the app into a social feed. This note reverse-engineers Wordle and the LinkedIn daily games, maps those mechanics onto hiking, and records why the game we built is **Ridge**.

## What those games actually do

The habit is not the theme. Wordle, Zip, Queens, Tango, and Pinpoint are different puzzles wearing the same loop.

### One puzzle, the same one for everybody

Wordle's word and Zip's grid are a pure function of the date. Strangers can talk about "today" without an account, and there is nothing to binge ahead of. The puzzle flips at local midnight. That scarcity is the product: tomorrow is the next session, not the next level.

### A session you can finish while the kettle boils

Zip is often under a minute. Queens and Tango are a few minutes. Wordle is a handful of guesses. None of them ask you to "engage." You open, you solve, you leave. The reward arrives before the impulse to quit.

### A streak, which is loss aversion with a number on it

Wordle's streak breaks if you miss a day or lose. The number is private until you choose to share it. What brings you back is not the puzzle you already beat. It is the streak you have not lost yet. LinkedIn's games add a personal best on top, so the same day's puzzle can be chased again without unlocking a second one.

### No archive that eats the habit

Practice modes and old puzzles exist around the edges of the LinkedIn games and the NYT crossword. The streak does not care. Playing ahead, or clearing a stack of puzzles in one sitting, would spend the reason to come back tomorrow. Scarcity only works if the app refuses to hand out the next one.

### Instant, honest feedback on the move you just made

Wordle colors every letter as soon as you submit. Zip's line either sticks to your finger or it doesn't. Queens highlights a conflict as you place a crown. Tango rejects a cell that breaks a rule. You never wonder whether the game understood you. The crunch is in the deduction, not in decoding the interface.

### A difficulty curve that is fair, then mean

Monday is not Sunday. Zip's larger grids, Queens' tighter color regions, and Tango's denser equal/opposite marks all raise the same skill instead of inventing a new one. Wordle stays one length but the letter information gets stingier across the week in the way people talk about it; the LinkedIn games are more explicit and just ship a harder board. Nobody is gated on trivia. A first-timer and a regular play the same rules.

### A timer, or a best, when the puzzle is a performance

Wordle spends a budget of guesses, so a clock would be noise. Zip spends a clock, because the path is a performance: once you see it, the pleasure is drawing it cleanly. The comparison that matters first is against yourself (your best on this puzzle), not against a crowd.

### The "I'm smart" beat

It lands the moment the last constraint collapses: the fifth green, the cell that could only have been the moon, the corridor that had to turn. That only works if the puzzle was solvable by reasoning. A trivia question about a famous trail fails here. Most people do not share a mental catalog of elevation profiles, the way English speakers share a word list. Pinpoint already shows the failure mode: if you do not recognize the category, you are not slow, you are locked out.

### A completion animation that is the payoff, not a sticker

Wordle flips the winning row and bounces it. Zip locks the path and flashes the grid. The animation restates the thing you just did. It is short, it plays once, and it respects Reduce Motion by getting out of the way.

### A share card that cannot spoil the puzzle

Wordle's emoji grid shows how you struggled and not what the word was. Zip shares a time, which cannot be used to copy the path. The grid is the growth loop: it is legible in a chat, it is a little bit of status, and it leaves today's puzzle intact for anyone who has not played. A public leaderboard is a different product. The share card is a postcard.

## Three hiking versions

| | Profile | Grade | Ridge |
|---|---|---|---|
| Verb | Guess which trail an elevation silhouette belongs to | Reorder scrambled profile segments so the elevations connect | Draw one route through a topo grid, cairns in order, every open cell once |
| Borrowed from | Wordle, Pinpoint | Tango's "the last cell is forced" | Zip |
| Fair? | No. It rewards having memorized famous trails. A new hiker cannot deduce Angels Landing from a squiggle. | Partly. Reading a profile is a real hiking skill, but the puzzle is short and the feedback arrives mostly at the joints. | Yes. The rules fit on one line. A first open and a hundredth open use the same deduction. |
| Instant feedback | Only between guesses. A wrong name teaches little. | A bad join can light up, but most of the board sits still while you think. | The line sticks or it doesn't, on every cell, under the finger. |
| Share without spoiling | A guess grid works, like Wordle, but only after you invent a fair vocabulary of answers. | Awkward. The share is either the order (a spoiler) or a bare time. | Time plus a five-mark pace line. The path never leaves the phone. |
| Feels like Apex | A quiz about the catalog. | A worksheet. | The thing the app is already about: choosing a line through terrain. |

**Grade** (order the elevations) was the closest runner-up and the one to steal from later if Ridge ever needs a second day-of-week variant. It is the wrong daily driver: too little to do with your hands, too little to say in a share, and too easy to turn into a chore.

**Profile** (name that trail) looks on-theme and plays off-theme. It is Pinpoint wearing a mountain. The "I'm smart" beat belongs to people who already know the trail.

## Ridge

You get one mountainside per day. Some cells are cliffs. The rest are open. Numbered cairns sit on open cells. Draw a single orthogonal path that:

- starts on cairn 1
- visits every open cell exactly once
- hits the cairns in order
- never enters a cliff

That is Zip, stated as a route. The path is a hike: trailhead, cairns, summit, no bushwhacking through the cliff, no crossing your own track.

### Why this is the one to build

- The skill is route-reading. It gets harder by giving you less room and more cairns, not by asking you to know a trail's name.
- The session matches the games people actually return to. Monday's 5×5 is a warm-up. Sunday's 6×6 with more cairns is still one sitting.
- Mastery and scarcity can coexist. You may reroute today to beat your time. You may not open tomorrow's ridge. The streak counts days you finished, and it breaks when a day passes unfinished.
- It is a pure function of the calendar date, so every phone computes the same board with no puzzle server and no network. Mock mode and a missing `.env` do not matter.
- The share is a postcard of how clean the line was. Five marks, a time, a streak. No coordinates, no cairn list, no path.
- It does not need a tab. One row on Home, next to the week, opens it. There is no follow graph and no public board of other people's times.

### How the mechanics land

| Mechanic | In Ridge |
|---|---|
| One puzzle for everyone | `buildRidge(date)` is seeded from the `YYYY-MM-DD` key. Same date, same cliffs, same cairns. |
| Short session | Weekday specs run from a 5×5 with four cairns (Monday, "Approach") to a 6×6 with eight (Sunday, "Summit"). |
| Streak | Local consecutive days finished. Stored on the phone. Shown on Home once today's ridge is in. |
| No binge | The screen only builds today's puzzle. Replay replaces the path on that same board and can only improve the stored time. |
| Completion | The line draws itself once, cells spring in, a success haptic, then the result. Reduce Motion skips the motion and keeps the result. |
| Spoiler-free share | `Ridge #335` / weekday and size / time and pace / five squares / streak. The squares are pace against par, not the route. |
| Difficulty curve | One new pressure at a time across the week: cliffs first, then a wider grid, then more cairns. Rules never change. |
| Instant feedback | A legal cell commits with a selection tick. Dragging back onto the previous cell undoes. An adjacent cairn taken out of order refuses, with an error haptic and a short shake. A cliff or a far cell is a no-op, not a scold. |
| Timer and best | The clock starts on the first cell and runs on wall time while the ridge is open. Par is derived from the open-cell count and the cairn count. The stored time is the best. |
| "I'm smart" | Cairns split the route into gaps you have to see. The last open cell is forced. That is the beat. |

### Weekday specs

Indexed by local weekday, Sunday = 0. Open cells are `rows × cols − blocked`. Generation promises that many cliffs, that many cairns, and a path that visits every remaining cell in cairn order. If a random layout will not grow a path, the builder falls back to a clipped serpentine with the same counts, then keeps the cairns on that path. The puzzle is never unsolvable.

| Day | Name | Grid | Cliffs | Cairns |
|---|---|---|---|---|
| Monday | Approach | 5×5 | 0 | 4 |
| Tuesday | Spur | 5×5 | 2 | 5 |
| Wednesday | Traverse | 5×6 | 3 | 5 |
| Thursday | Switchback | 6×6 | 4 | 6 |
| Friday | Ridge | 6×6 | 5 | 6 |
| Saturday | Arete | 6×6 | 6 | 7 |
| Sunday | Summit | 6×6 | 4 | 8 |

Par seconds are `10 + open cells × 0.9 + cairns × 2`, rounded. The five share marks cut that pace at 0.75×, 1×, 1.35×, and 1.8× par. Five marks is a clean line. One mark is a scramble. Finishing still fills the first mark: a solved ridge is never a blank card.

### What the screen is

Home grows one row, "Ridge," under the week summary. Unsolved, it names the day and the spec ("Tuesday · Spur"). Solved, it shows the time and the streak. The row opens a stack screen. No new tab.

The board is a zinc surface, 1px borders, radii at or under 12. The route and the cairn numerals use sage `#8B9A6D`. Everything else uses the app palette, so light and dark stay in the same system. Copy is the rule and the numbers: "Fill every open cell. Cairns in order."

Stats stay beside the result: solved, current streak, longest streak, and this week's seven marks. They are yours. They are not a leaderboard.

### Explicitly not in this game

- A feed post, a follow, or anyone else's time.
- A public or friends leaderboard.
- An archive of past ridges, or a way to open tomorrow's.
- A reminder nagging you to play. The hike nudges already exist and should keep meaning "go outside."
- Trail-name trivia, catalog data, or anything that needs the network.

## Code

- `lib/ridge/date.ts` — local date key, puzzle number, previous day.
- `lib/ridge/puzzle.ts` — spec, seeded generation, `stepPath`, `isSolved`, and an independent solver.
- `lib/ridge/stats.ts` — streak, par, pace, share text. Pure.
- `stores/ridgeStore.ts` — the persisted record. Phone only.
- `hooks/useRidge.ts` — today's session: clock, draft, solve.
- `components/ridge/` — the Home row, the board, the result.
- `app/ridge.tsx` — the screen. Thin.

Node tests cover generation (same date, same board; the weekday spec; a legal solution), the move rules, the independent solver, streak math, and a share string that contains pace and not the path.
