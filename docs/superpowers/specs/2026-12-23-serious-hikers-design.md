# Trail page for serious hikers

Approved by the owner 2026-12-23 ("Build all six"), from a drawing of the Mount Whitney page.

**Why.** The catalog (69,722 US trails) is not the gap. Planning and safety are: the route was a line on a blank card, the weather was for the trailhead only, and nothing helped you on the trail.

**Pieces**
1. Topo or satellite map at the top of the page, opening a full-screen map you can zoom. Still image on the page (scrolls well, one map request), Mapbox GL in the existing WebView full screen.
2. Weather at the top as well as the trailhead, plus National Weather Service alerts for both.
3. Climb for every mile, on lines whose direction is known (not loops, parks or part loops).
4. GPX of the trail: line, heights, named stops. Not for parks, where only one path is mapped.
5. Share plan: day, start time, expected finish, trailhead. Text through the share sheet. Never implies live tracking.
6. While recording: topo map, distance and climb left, off-trail warning. Behind Settings > On-trail guide, **off by default**, until the owner has walked with it.

**Not in it:** offline maps, custom routes, permits, closures, water, campsites, dog rules. The app must not suggest it has them.

**Calls made while building**
- Open-Meteo's 10 m gusts don't change with the height asked for (checked: 39 mph at both 4,355 m and 4,413 m, while free-air wind near 4,250 m was 54 mph). The top's wind is the stronger of the gust and the wind at the pressure level nearest its height.
- A failed alert check says so. It never looks like "no alerts".
- Off-trail distance has the GPS error taken off, needs three fixes over 15 s, arms only after you have been on the trail, and warns once per departure. Lines are simplified by 6 m or more, so the threshold is 40 m.
- Detection runs from the recorder's own location path, so it works with the screen locked.
- Progress is matched near the last position, not to the nearest point anywhere, or switchbacks and out-and-backs would jump.
- The plain drawn track stays under the live map and shows whenever the map can't load.

**Approaches not taken:** native Mapbox SDK (needs an App Store build; the owner already chose the WebView), and a live map inside the scrolling page (traps scrolling, loads a map on every visit).
