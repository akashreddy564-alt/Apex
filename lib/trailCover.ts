/**
 * The image behind a trail card: the newest hike photo of that trail, else a
 * label-free satellite shot with the route drawn on it, else nothing.
 * Pure, so it runs under node tests (no `@/` imports).
 */

type Coordinate = [number, number] | [number, number, number];

type LineString = { type: 'LineString'; coordinates: Coordinate[] };

type CoverLog = { trail_id: string; photos: string[]; created_at: string };

/** Where a framed map image looks: its logical size, center and Mapbox zoom (512 px tiles). */
export type CoverFrame = { width: number; height: number; lng: number; lat: number; zoom: number };

/** `frame` is set when the image was framed by `coverFrame`, so points can be placed on it. */
export type TrailCover = { kind: 'photo'; uri: string } | { kind: 'map'; uri: string; frame?: CoverFrame };

/** Route colour on the satellite image (Bone). */
const ROUTE_COLOR = 'EDE6D6';
const MAX_POINTS = 300;

/** Logical pixels; Mapbox serves @2x. Its static API caps each side at 1280. */
export type CoverSize = { width: number; height: number };
const CARD_SIZE: CoverSize = { width: 600, height: 340 };

/** Google encoded polyline, precision 5. Input is [lng, lat]. */
export function encodePolyline(coordinates: Coordinate[]): string {
  let out = '';
  let prevLat = 0;
  let prevLng = 0;
  const push = (delta: number) => {
    let v = delta < 0 ? ~(delta << 1) : delta << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    out += String.fromCharCode(v + 63);
  };
  for (const [lng, lat] of coordinates) {
    const la = Math.round(lat * 1e5);
    const ln = Math.round(lng * 1e5);
    push(la - prevLat);
    push(ln - prevLng);
    prevLat = la;
    prevLng = ln;
  }
  return out;
}

function thin(coordinates: Coordinate[]): Coordinate[] {
  if (coordinates.length <= MAX_POINTS) return coordinates;
  const step = (coordinates.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => coordinates[Math.round(i * step)]);
}

export function mapCoverUrl(
  path: LineString,
  token: string | undefined,
  size: CoverSize = CARD_SIZE,
  /** Space around the route, in logical pixels; small cards want less. */
  padding = 60,
): string | null {
  if (!token || path.coordinates.length < 2) return null;
  const line = encodeURIComponent(encodePolyline(thin(path.coordinates)));
  return (
    'https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/' +
    `path-4+${ROUTE_COLOR}-0.9(${line})/auto/${size.width}x${size.height}@2x` +
    `?padding=${padding}&access_token=${token}`
  );
}

const TILE = 512;
/** Closest zoom a framed cover uses: a very short route still shows its surroundings. */
const MAX_ZOOM = 17;

/** Web Mercator, 0..1 across the world. */
function mercator(lng: number, lat: number): { x: number; y: number } {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const rad = (clamped * Math.PI) / 180;
  return { x: (lng + 180) / 360, y: (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 };
}

/**
 * The center and zoom that fit the route inside `size` with `padding` on every
 * side, computed here rather than left to Mapbox's `auto`, so the app knows
 * exactly where each point of the route lands on the image.
 */
export function coverFrame(path: LineString, size: CoverSize, padding = 60): CoverFrame | null {
  if (path.coordinates.length < 2) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [lng, lat] of path.coordinates) {
    const p = mercator(lng, lat);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const roomX = Math.max(1, size.width - padding * 2);
  const roomY = Math.max(1, size.height - padding * 2);
  const fit = Math.min(roomX / Math.max(maxX - minX, 1e-12), roomY / Math.max(maxY - minY, 1e-12));
  const zoom = Math.max(0, Math.min(MAX_ZOOM, Math.log2(fit / TILE)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const lng = cx * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * cy))) * 180) / Math.PI;
  return { width: size.width, height: size.height, lng, lat, zoom };
}

/** Each [lng, lat] as logical pixels on an image framed by `frame`. */
export function projectOnCover(coordinates: Coordinate[], frame: CoverFrame): { x: number; y: number }[] {
  const center = mercator(frame.lng, frame.lat);
  const scale = TILE * 2 ** frame.zoom;
  return coordinates.map(([lng, lat]) => {
    const p = mercator(lng, lat);
    return { x: frame.width / 2 + (p.x - center.x) * scale, y: frame.height / 2 + (p.y - center.y) * scale };
  });
}

/** The route on a topo map: red, which no map feature there uses. */
export const TOPO_ROUTE = '#B3261E';

/** A satellite (or topo) image of `frame` with the route drawn on it. */
export function framedMapUrl(
  path: LineString,
  token: string | undefined,
  frame: CoverFrame,
  look: 'satellite' | 'topo' = 'satellite',
): string | null {
  if (!token || path.coordinates.length < 2) return null;
  const line = encodeURIComponent(encodePolyline(thin(path.coordinates)));
  const at = `${frame.lng.toFixed(6)},${frame.lat.toFixed(6)},${frame.zoom.toFixed(3)}`;
  const topo = look === 'topo';
  // Mapbox writes contour heights in metres, so the still image leaves them off.
  const noMetres = `setfilter=${encodeURIComponent('["==",["get","ele"],-1]')}&layer_id=contour-label&`;
  return (
    `https://api.mapbox.com/styles/v1/mapbox/${topo ? 'outdoors-v12' : 'satellite-v9'}/static/` +
    `path-4+${topo ? TOPO_ROUTE.slice(1) : ROUTE_COLOR}-${topo ? 1 : 0.9}(${line})/${at}/${frame.width}x${frame.height}@2x` +
    `?${topo ? noMetres : ''}access_token=${token}`
  );
}

export function trailCover(
  trailId: string,
  path: LineString,
  logs: CoverLog[],
  token: string | undefined,
  size: CoverSize = CARD_SIZE,
  /** Frame the map here instead of with Mapbox's `auto`, so the caller can place points on it. */
  options: { framed?: boolean } = {},
): TrailCover | null {
  let newest: CoverLog | null = null;
  for (const log of logs) {
    if (log.trail_id !== trailId) continue;
    if (!log.photos.some((p) => !p.startsWith('sb:'))) continue;
    if (!newest || log.created_at > newest.created_at) newest = log;
  }
  const photo = newest?.photos.find((p) => !p.startsWith('sb:'));
  if (photo) return { kind: 'photo', uri: photo };
  if (options.framed) {
    const frame = coverFrame(path, size);
    const framed = frame ? framedMapUrl(path, token, frame) : null;
    return framed && frame ? { kind: 'map', uri: framed, frame } : null;
  }
  const map = mapCoverUrl(path, token, size);
  return map ? { kind: 'map', uri: map } : null;
}
