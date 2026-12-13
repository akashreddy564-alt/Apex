# Smarter trail search

Status: approved by the owner on 2026-12-11, with the "Loved by N hikers" count removed.
Marks: **[owner]** decided by the owner. **[call]** proposed here, open to change.

## Why

A user said the app is either not intuitive or that finding trails is impossible. The owner wants a versatile search: type a city and get popular trails and lists in or near it, find trails nearby, and perhaps see trending searches.

Search today matches letters in a trail's name or town, so you need to know a trail's name already. Run against the live catalog (69,722 US trails), without a location, on 2026-12-11:

| Typed | Result |
|---|---|
| Denver | Denver Fork Bike Trail, Iowa, first |
| Boulder, CO | Boulders, Leadville, first |
| Atlanta trails | Suwanee GA, Doral FL, Old Orchard Beach ME |
| easy hikes near me | nothing |

Before typing, everyone sees the same 23 famous trails. A failed request also reads as "No trails match".

## Goals

1. Typing a US city, state or well-known outdoor place shows good trails in or near it.
2. Plain requests work: "waterfalls near me", "easy hikes near Atlanta", "within 20 miles of Boulder".
3. Someone who types nothing still finds trails near them.
4. Searching a trail by name works at least as well as today.

## Not in this version

- AI reading of searches. [owner]
- Hand-picked city lists. [owner]
- Any count or tag of how many hikers loved or ranked a trail. [owner] Rankings stay friends-only.
- Trending searches. [call] See "Trending" below.
- A map you browse. [call] A separate project.
- Trails outside the US: the catalog has none.
- Dog, kid, shade, parking, permit or crowd filters: there is no data for them.

## What would make this a failure

- Calling a trail "popular" or "loved" when no Apex hiker has said so.
- Showing catalog distance or climb. The owner hid them on purpose (commit bc737e4) because many are wrong.
- Breaking search in app versions already installed.
- Revealing what one person searched, hiked or ranked.

## Approaches considered

**What "popular" means**
- Automatic, from public signals. **Picked [owner].** It can reach everywhere, but is weak where few places are well known.
- Hand-picked lists. Best quality, but slow to make and few cities.
- Both.

**How a search is understood**
- Built-in rules plus place lookup. **Picked [owner].** Fast, with no AI cost. Unusual phrasing falls back to name matching.
- AI reads each search. More flexible, but slower, costs money per search, sends typed text to another company, and can understand requests the data can't answer.

## What people see

### Home [call]

The small magnifier in the header becomes a full-width search bar under it: "Search a city, park or trail". It opens the search screen with the keyboard up. The header magnifier goes away.

Home's "Popular trails near you" row uses the new ranking and is titled "Well-known trails near you", or "Trails near you" when none qualify. Without location it keeps "Popular on Apex" and the "Near me" button.

If nothing can be loaded, the row shows the bundled trails within 60 miles as "Trails near you", with their distance. If none are that close, it shows the hand-picked trails in their usual order as "Popular on Apex", with the region, no distance and no "Near me" button, since location is already on. When a later lookup fails, the trails already shown stay if they were found nearby.

### Search screen, before typing

1. Recent searches: the last 8, each removable, with "Clear".
2. Suggested searches as chips: "Waterfalls near me", "Summits near me", "Easier hikes near me". The first chip follows the season: waterfalls March to August, summits September and October, easier hikes November to February. [call]
3. With location: "Well-known near you". Without it, or if that takes too long: the 23 curated trails as today.

"Near me" is the first chip, before the suggestions. It asks for location only when tapped, then shows "Well-known near you"; with location already known it searches "Near me". If location was refused before that tap, it opens Settings.

### Typing a place

```
🔍 Denver
📍 Denver, CO                  Also: Denver, NC · Denver, PA
[Summits] [Waterfalls] [Easier] [In town]
Well known nearby
   Mount Morrison Trail
   Morrison, CO · 14 mi away · Summit
More trails nearby
Trails named "Denver"
```

- Order: best match, trails you added, the place and "Also", chips, a note when nothing fits the chips, well known, more, then trails of that name. Chips stay above the lists, so a tap never moves them.
- While a name is half typed ("Denv"), matching places appear as rows to tap. The full place view appears once the text equals a place's name or a row is tapped.
- If several places share a name, the nearest to the hiker wins, or the place service's first choice without location. Up to 3 others appear under "Also", never two with the same label [call]. A little-known lake or peak isn't guessed when the trail of that name is somewhere else; it is offered as a row to tap. [call]
- If the text is also a trail's exact name ("Stone Mountain"), that trail sits above the place as "Best match". A trail that isn't well known and is over 60 miles from the place (or the hiker) goes under "Trails named" instead: "Moab" means the town, not Moab Trail in Colorado. Typing "Moab Trail" in full still puts it on top. [call]
- Under a place, "Trails named" lists only trails whose name holds the text from the start of a word, so "Ames" doesn't list James Peak or trails in Jamestown. Without a place it also lists misspellings and trails in a town of that name, and then says "Trails matching". [call]
- Up to 10 well-known trails, then up to 20 more, nearest first. "Well known" looks within 40 miles, and within 60 if fewer than 6 qualify. [call]
- If none qualify, that section is left out and the list starts at "Trails near Ames, IA".
- A state ("Colorado") shows well-known trails across the state, with no distance.
- "Colorado Trail" (singular) is a state and a trail. Trails whose name starts with the whole text go above the state's lists, under "Trails named “Colorado Trail”". "Colorado trails" stays the state alone.

### Result rows

Name, then town, distance away and at most one tag: Summit, Waterfall or Lake. Distance away is a straight line to the trailhead. In the place's own lists it is from the place searched, and near the hiker it is from the hiker. In "Best match" and "Trails named" it only shows when the hiker's position is known, and is from there; otherwise the row has the town alone. VoiceOver reads the same. A trail you've hiked keeps showing your own distance. "Not hiked yet" goes away, and nothing replaces it with catalog length. [call]

### When something goes wrong

- No connection: matches from trails saved on the phone, with "You're offline. Showing saved trails."
- A server call that takes more than 8 seconds is stopped and counts as a failure (3 seconds for Mapbox, which is only one of the sources). A failed search says "Couldn't search." or "Couldn't load trails near X.", with Try again, and lists matching saved trails under "Saved trails".
- A filter search in an area whose trails have no scores yet counts as a failure too. It never says "No waterfall trails within 60 miles".
- A failed request: "Couldn't search. Try again" with a button. Never "No trails match".
- The place is found but its trails don't load: "Couldn't load trails near Denver, CO." with "Try again", above any trails of that name. For "near me": "Couldn't load trails near you."
- Place lookup fails: name matches still show.
- A request we can't answer ("dog friendly"): the rest of the search runs, with "Apex doesn't know which trails allow dogs yet."
- Nothing matches: suggest a nearby town or "Near me", and keep the note that a hike can still be named when logged.

## How typed text is understood

A pure function in `lib/` turns text into a request, with node tests. It runs on the phone.

| Part | Words | Effect |
|---|---|---|
| Filler | trail(s), hike(s), hiking, best, good, popular, top, in, near, around | Dropped from place and name matching |
| Here | near me, nearby, close by, around me | Uses the hiker's location |
| Distance | within N miles / mi / km | Sets the radius, up to 60 miles |
| Feature | waterfall(s), falls; summit, peak, mountain top; lake(s) | Filters by feature |
| Effort | easy, easier, beginner, short; hard, challenging, steep | Filters by rough effort |
| Shape | loop; out and back | Filters by shape |
| State | ", CO", "Colorado" | Narrows places and names |
| Unknown to us | dog, kid, stroller, shade, parking | Shows the note above |

For matching places and trail names, "mt" and "mt." read as "mount", and "mtn" as "mountain", both ways: "mt si" finds Mount Si, and "mount daniel" finds Mt. Daniel. Headings keep what was typed. A last "mt" is never Mount, because it is Montana ("Helena, MT"). Both the phone (`lib/mountWords.ts`) and the server do this. One list of examples tests both.

**State codes.** A code counts after a comma or a name, in any case ("boulder, co", "boulder co"). In capitals it also means the whole state alone ("CO"), after in or near ("hikes in CO"), or after words that aren't a name ("easy hikes MT"). In, or, me, hi, ok and oh are words too, so they count only after a comma, or in capitals after a name, after in or near, or alone. "trails near ME" is Maine, but with every word in capitals "NEAR ME" is still near me. Lower-case codes after in or near stay town searches ("hikes in co").

LA in capitals is Los Angeles. It is Louisiana only after a comma or one of the state's better-known towns (a list in `lib/searchText.ts`). After another name ("Griffith Park LA") it means California.

The original text is always tried as a trail name first, so "Twin Falls", "Lake Trail" and "Loop Trail" still find trails with those names. Words become filters only when something else is left ("waterfalls near Denver"), when "near me" is present, or when the whole search is just filter words ("easy waterfalls"), which then uses the hiker's location or asks for it.

"Easier" and "harder" use the existing National Park Service formula in `lib/trailDifficulty.ts` on catalog numbers: easier is below 50, harder is 150 and up. [call] The numbers stay hidden, and the label says "Easier", not "Easy".

## Finding places

Two sources, checked together. Without location, a well-known outdoor place beats a small town of the same name ("Zion" is the park, not Zion, Illinois). With location, the nearest of the matches wins unless it is far less known.

1. **Our own table of outdoor places** (below), so "Zion", "Yosemite" and "Mount Si" work.
2. **Mapbox place search**, already used by `PlaceSearchField`, limited to the US, for cities, towns and states. `placeHits` currently drops coordinates and must keep them.

Mapbox coordinates are used for the search and not saved. Recent searches store the typed text only, on the phone, and look the place up again. They are cleared on sign-out and account deletion.

Place search sends what is typed, and the hiker's rough location when allowed, to Mapbox as they type. The app already does this when naming a trail's town, but the privacy page lists Mapbox only for the flyover. It needs updating, and the App Store privacy answers checking, before this ships. A search made only of filter words and "near me" is never sent.

## The automatic ranking

### Data

- **`notable_places`**: name, kind (peak, waterfall, lake, park, canyon, beach, trail), point, state, and how many Wikipedia languages cover it. It comes from Wikidata, which is free to reuse (CC0), one state at a time. Zoos, aquariums, theme parks, gardens, museums and city squares are excluded by type. Wikipedia page views are not used: the service refused the test after a few dozen requests.
- **`trail_search`**: one row per catalog trail with its score, a well-known flag, summit / waterfall / lake flags and effort band. It is separate from `trails`, so `trails_api` and current app versions are untouched and a rescore never edits trails.

- **Feature points**: every named US waterfall, summit and lake, from the US government's place names file (USGS GNIS, public domain), in one download. Wikidata can't do this job: it lists one waterfall within 40 miles of Denver, one near Anchorage and none near Athens GA or Ames. The GNIS file itself has not been tested yet; checking its coverage is the first build step. A trail gets a tag when it passes within 150 m of a summit or 300 m of a waterfall or lake, or when its name says so ("Falls", "Peak", "Lake").

- **`graded_lines`**: the paths OpenStreetMap mappers graded `sac_scale` 4 to 6 (the alpine grades, where hands are needed), with their lines: 954 ways from saved, owner-approved Overpass answers. © OpenStreetMap contributors, Open Database License (ODbL), the same credit the app already shows for trail lines. Milder grades aren't kept, so a trail with no match isn't necessarily easy.

Fame decides what is well known. Feature points only decide tags and filters. If no waterfall trail is within 60 miles, the app says so instead of showing other trails.

All of it has row security on and no direct access. Only the functions below read them.

### Score

- Fame of the best nearby place: `ln(languages + 1)`, times 2 if the trail's name matches, 1.5 if the trail passes within 150 m, 0.7 within 800 m, 0.25 within 3 km.
- Plus climb in metres, capped at 600, divided by 400.
- Minus 1 for city streets and bike paths ("mall", "bikeway", "cycleway", "cycletrack", "cycle path", "street path"), greenways, "connector", "unofficial", "academy", "boulevard" and horse trails, and for names ending in "route" unless they end in "hiking route".
- Minus 1 if under 1 km.

A trail is well known when all of these hold:

- It scores 2.5 or more.
- It has a real link to a place: one within 3 km shares its name, or the trail passes within 150 m of one. That can be any place nearby, not only the one behind the fame. Climb alone, or something famous nearby, is never enough.
- It has none of the name penalties above.
- It doesn't look like a climbing route.

The 23 curated trails were picked by hand and count as well known, even when steep.

**Never well known.** `not_well_known` is a short list of trails, by id, that need ropes, climbing or a canyoneering permit and that no rule catches: The Brothers, Sloan Peak, Mt. Daniel, Three Fingers, White Chuck Mountain and Mount Pugh in Washington, The Subway (all three) and the Zion Narrows from the top in Utah. It wins over everything, curated trails too. They are still found by name and in nearby lists. To add one, insert its id and the reason, then rescore its state.

**Climbing routes.** A trail looks like one when any of these holds:

- Its name says so: climb, climber, climbing, couloir, scramble, mountaineering, boot path, winter route, glacier route, "route #", or ending in "approach" or "traverse".
- It follows paths graded alpine for 100 m or more. Only the part within 10 m of a graded path counts. With 25 m, trails that merely cross or leave one reached 100 m (Yonah Mountain did); with 10 m, crossings stay at 75 m or less and real overlaps start at 134 m. Those two figures come from the 8,761 trails of the test areas, not the whole collection.
- It gains 300 m or more per km of its line (of its listed distance, if it has no line).
- It is 400 m or more higher or lower than it was exactly 1 km back. That is checked at every point of its elevation profile, and the elevation 1 km back is read between the two points around it, since long lines have points far apart.

It can still be found by name and in plain nearby lists. Leaving out a steep hike is better than recommending a climb, so some popular hikes are left out too: by grade, Longs Peak, Mount Olympus near Salt Lake City, O'Malley Peak near Anchorage, and Grandfather Trail and Daniel Boone Scout Trail in North Carolina; by steepness, Fern Canyon near Boulder and Echo Canyon in Phoenix. Some climbs pass these rules: The Brothers and Sloan Peak have no alpine grade, and only 64 m of Mt. Daniel follows a graded path. That is what the list above is for. `scripts/search/well_known_export.sql` lists every well-known trail, steepest first in each state, to be read in full after scoring.

**Order.** Well-known trails for a place are ordered by score minus 1 point per 10 miles. In a name search, distance only separates equal matches, by 1 point per 60 miles. A list for a whole state puts well-known trails first, then goes by score. The app collapses repeats of a name within 2 miles into one row.

**Tag.** If the place behind the fame is a peak, waterfall or lake and the trail has that feature, that is its tag. Otherwise the first it has of waterfall, summit, lake. A filtered list always shows the feature asked for.

The rules were set on nine places, then tried unchanged on four new ones. Asheville came out good, Salt Lake City and Phoenix fair, and Portland poor: city paths take half its top ten.

Nearby lists go nearest first in three groups: ordinary trails, those under 1 km, then every trail with a name penalty.

**Not open.** A name that says the trail isn't built or isn't open keeps it out of nearby and state lists. It is still found by name. The words are planned, proposed, future, under construction, closed, abandoned, decommissioned, and not (yet) open or built, and they count only in brackets or at the end after a dash. "Closed Canyon" and "(closed to bikes)" are left alone.

### Server functions

All new. `search_catalog`, `catalog_near` and `popular_near` stay as they are for installed versions.

- `find_places(text, location)`: matches in `notable_places`: an exact name first, then names with a word that starts with the text, then names that only contain it. Within each, most Wikipedia languages first. It needs at least 3 letters or digits.
- `trails_by_place(point or state, radius, filters, limit)`: ranked trails with distance away and tags.
- `search_trails(text, state, location, filters, limit)`: name matches, better known first among equal matches. Names that only resemble the text (a typo) come last, closest spelling first.

They work signed out, read catalog trails only, cap every limit and radius, and use the existing indexes. Target: under 500 ms on the server for a big city.

If these functions aren't on the server, the app falls back to `search_catalog` and the 23 curated trails. The migration and the data load still go first, and the app update second.

Curated trails have no `state` value, so state searches read it from the end of their region ("Blairsville, GA"), or from their trailhead where the region has no town.

On the phone, matching trails you or people you follow added still come first, as today.

## Trending [call]

Left out of this version. With 41 profiles, a "trending" list could show one person's search. It would also mean collecting searches, which needs a privacy page and App Store privacy label change. Nothing is collected now.

Worth revisiting at about 1,000 people searching each month. It would then count places and trails opened, never typed text, and show only those opened by 10 or more people.

## Checks before it ships

Search check list, run against real data:

| Search | Must show |
|---|---|
| Denver | Denver CO, with Mount Morrison and Bear Peak area trails well known; nothing from Iowa above them |
| Boulder, CO | Trails around Boulder CO first |
| Atlanta trails | Same as "Atlanta"; Stone Mountain and Kennesaw Mountain well known |
| Seattle | Mount Si and Twin Falls well known |
| Dahlonega | Blood Mountain and Yonah Mountain well known |
| Anchorage | Well-known trails near Anchorage; tested for the first time here |
| Ames | Trails near Ames; campus paths never called well known |
| Zion | Angels Landing |
| stone mountain | A Stone Mountain trail as best match |
| Twin Falls | Trails with that name, and the Idaho city |
| waterfalls near me | Waterfall trails, or a location request |
| easy hikes near Atlanta | Easier trails near Atlanta |
| dog friendly hikes Denver | Denver results and the note |

Also: node tests for the text rules, screen tests for each state above, type check, the web build at 390×844, and one phone pass at the end. Location refused, signed out, and offline are each covered.

## Order of work and approvals

1. Check GNIS coverage, then the places tables, scoring and server functions, tested away from the live database.
2. Text rules and the search screen.
3. Home search bar and nearby row.

The owner approves each of these when it comes up:

- Applying the migration to the live database.
- Loading places and scores, run from the owner's terminal with `APEX_DB_URL`.
- Updating the privacy page and App Store privacy answers.
- Sending the app update. It needs no new store build. It is built on 657d61b, the code live 1.0.4 users run; whether 1.0.3 also gets it is decided then.

## Left to the builder

File layout, query design, the exact score cut-off (within the check list), animation and loading details. Visual style follows the app's existing cards and type.
