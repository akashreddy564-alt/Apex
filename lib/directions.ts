/**
 * Directions to a trail in Apple or Google Maps. Google knows most trails as
 * places, with their own parking and entrance, so it gets the trail's name;
 * the mapped line can start in the woods. Pure, so it runs under node tests.
 */
import type { TrailPoint } from './trailInfo.ts';

/** Words that name no trail in particular: "Blue Trail" would open whichever one Google likes best. */
const ANY_TRAIL = new Set(
  ('a an and at of on the to in by trail trails path paths loop loops route walk way track hike hiking trailhead connector connecting connection access spur link segment section ' +
    'multi use multiuse unofficial main short long half full mile miles km easy moderate hard difficult ' +
    'north south east west northern southern eastern western upper lower inner outer middle old new big little first second ' +
    'red blue green yellow white orange black purple pink brown gray grey silver gold ' +
    'nature scenic interpretive discovery fitness exercise perimeter wildlife observation wildflower equestrian horse bike biking mountain ' +
    'lake lakeside lakeshore river riverside creek pond ridge ridgeline hill hilltop valley forest woods woodland meadow overlook view vista bluff beach park ravine marsh wetland prairie canyon falls waterfall summit peak').split(' '),
);

/** "Vickery Creek Trail, Roswell, GA": what to ask Google for. Null when the name alone wouldn't find this trail. */
export function placeName(trail: { name: string; region: string; source?: 'catalog' | 'user' }): string | null {
  // A hiker's own trail is on no map but theirs.
  if (trail.source === 'user') return null;
  const name = trail.name
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/#\s*[\w.-]+/g, ' ')
    .replace(/^CRNRA\s*-\s*/i, 'Chattahoochee River National Recreation Area ')
    .replace(/\s+/g, ' ')
    .trim();
  const telling = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !/^\d+$/.test(word) && !ANY_TRAIL.has(word));
  if (telling.length === 0 || !trail.region.trim()) return null;
  return `${name}, ${trail.region.trim()}`;
}

const at = (point: TrailPoint) => `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;

export const appleDirections = (point: TrailPoint): string => `https://maps.apple.com/?daddr=${at(point)}&dirflg=d`;

/** To the named place, or to the point without a name. Opens the Google Maps app when it is installed, else the browser. */
export const googleDirections = (to: string | TrailPoint): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(typeof to === 'string' ? to : at(to))}&travelmode=driving`;
