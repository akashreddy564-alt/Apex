/**
 * Which map squares ("tiles") a trail needs to be readable with no signal: the
 * area around it from far out, and the ground beside the path up close. The
 * squares are the US Geological Survey's own topo map, public domain and free
 * to save. Pure, so node tests run it.
 */
import type { LonLat } from './trailLine.ts';

export interface Tile {
  z: number;
  x: number;
  y: number;
}

/** The topo map ends at 16: a square is about 500 m wide there. */
export const TILE_MAX_ZOOM = 16;
export const TILE_MIN_ZOOM = 10;
/** Up to here the whole area is saved; closer in, only a band along the path. */
const AREA_ZOOM = 14;
/** Around the trail's box: enough to see the road in and the next ridge. */
const MARGIN_M = 2000;
/** About 25 MB. A longer trail does without the closest level rather than fill the phone. */
export const TILES_MAX = 900;
/** What one square weighs on average, for the size shown before saving. */
const TILE_BYTES = 26_000;

const EARTH_M = 40_075_016;
/** Web Mercator, 0 to 1 across the world. */
export function mercator([lon, lat]: readonly number[]): [number, number] {
  const s = Math.sin((Math.max(-85, Math.min(85, lat!)) * Math.PI) / 180);
  return [(lon! + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

export const tileKey = ({ z, x, y }: Tile): string => `${z}/${x}/${y}`;

/** "15/8712/13021" as a tile, or null for anything else: keys come back from the map page. */
export function readTileKey(key: unknown): Tile | null {
  const parts = typeof key === 'string' ? /^(\d{1,2})\/(\d{1,6})\/(\d{1,6})$/.exec(key) : null;
  return parts ? { z: Number(parts[1]), x: Number(parts[2]), y: Number(parts[3]) } : null;
}

export const tileUrl = ({ z, x, y }: Tile): string => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/${z}/${y}/${x}`;

function areaTiles(points: [number, number][], z: number, marginM: number, lat: number): Tile[] {
  const n = 2 ** z;
  const margin = marginM / (EARTH_M * Math.cos((lat * Math.PI) / 180));
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const cell = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
  const tiles: Tile[] = [];
  for (let x = cell(Math.min(...xs) - margin); x <= cell(Math.max(...xs) + margin); x++) {
    for (let y = cell(Math.min(...ys) - margin); y <= cell(Math.max(...ys) + margin); y++) tiles.push({ z, x, y });
  }
  return tiles;
}

/** Every square the path crosses, and those around each. */
function bandTiles(points: [number, number][], z: number): Tile[] {
  const n = 2 ** z;
  const crossed = new Set<string>();
  const add = (px: number, py: number) => crossed.add(`${Math.floor(px * n)}/${Math.floor(py * n)}`);
  points.forEach((p, i) => {
    add(...p);
    const next = points[i + 1];
    if (!next) return;
    // Points can be far apart on a straight stretch: step no more than half a square.
    const steps = Math.ceil(Math.max(Math.abs(next[0] - p[0]), Math.abs(next[1] - p[1])) * n * 2);
    for (let s = 1; s < steps; s++) add(p[0] + ((next[0] - p[0]) * s) / steps, p[1] + ((next[1] - p[1]) * s) / steps);
  });
  const around = new Map<string, Tile>();
  for (const key of crossed) {
    const [x, y] = key.split('/').map(Number) as [number, number];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tile = { z, x: x + dx, y: y + dy };
        if (tile.x >= 0 && tile.y >= 0 && tile.x < n && tile.y < n) around.set(tileKey(tile), tile);
      }
    }
  }
  return [...around.values()];
}

/** The trail's squares, widest first, so a save that is cut off still has a map. Empty without a line. */
export function trailTiles(path: readonly (readonly number[])[]): Tile[] {
  const clean = path.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])) as LonLat[];
  if (clean.length < 2) return [];
  const points = clean.map(mercator);
  const lat = clean[0]![1];
  const tiles: Tile[] = [];
  for (let z = TILE_MIN_ZOOM; z <= TILE_MAX_ZOOM; z++) {
    const band = bandTiles(points, z);
    const area = z <= AREA_ZOOM ? areaTiles(points, z, MARGIN_M, lat) : band;
    // The box of a long diagonal trail is mostly not the trail.
    const level = area.length > TILES_MAX / 6 ? band : area;
    if (tiles.length + level.length > TILES_MAX) break;
    tiles.push(...level);
  }
  return tiles;
}

/** "5 MB". */
export function megabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
}

export const tilesBytes = (count: number): number => count * TILE_BYTES;
