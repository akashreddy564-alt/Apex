/**
 * Summit, the daily landmark guess. One famous natural landmark a day (a
 * peak, a waterfall, a canyon, an arch…), the same for everyone, shown as a
 * zoomed-in, blurred photo. Today's kind is shown from the start. Each wrong
 * guess says how far off it was (miles, which way, and higher or lower when
 * both are peaks), clears the photo and unlocks the next clue. Six guesses.
 * Pure.
 */

import { encodePolyline } from './trailCover.ts';

export const MAX_GUESSES = 6;

export type LandmarkKind =
  | 'mountain'
  | 'volcano'
  | 'waterfall'
  | 'canyon'
  | 'rock'
  | 'glacier'
  | 'coast'
  | 'lake'
  | 'desert'
  | 'geothermal'
  | 'trail';

export interface SummitPlace {
  id: string;
  name: string;
  /** Summit height in metres, for peaks only. */
  elevationM: number | null;
  region: string;
  country: string;
  /** Defaults to a mountain (the original list was all peaks and trails). */
  kind?: LandmarkKind;
  /** Other names people type: "Ayers Rock", "Iguaçu Falls". */
  aliases?: readonly string[];
  /** [lat, lon]. Falls back to PLACE_COORDS for the original list. */
  coords?: readonly [number, number];
}

/** "A waterfall": what today's photo is, shown before the first guess. */
export const KIND_LABEL: Record<LandmarkKind, string> = {
  mountain: 'A mountain',
  volcano: 'A volcano',
  waterfall: 'A waterfall',
  canyon: 'A canyon',
  rock: 'A rock formation',
  glacier: 'A glacier',
  coast: 'A stretch of coast',
  lake: 'A lake',
  desert: 'A desert landscape',
  geothermal: 'A geyser or hot spring',
  trail: 'A famous trail',
};

export function kindOf(place: SummitPlace): LandmarkKind {
  return place.kind ?? 'mountain';
}

export function coordsOf(place: SummitPlace): readonly [number, number] | null {
  return place.coords ?? PLACE_COORDS[place.id] ?? null;
}

const isPeak = (place: SummitPlace) => {
  const kind = kindOf(place);
  return (kind === 'mountain' || kind === 'volcano') && place.elevationM != null;
};

/**
 * The answers: places most people know as mountains, each with a licensed
 * photo. Trails, treks and big walls are left out (they're harder to name
 * from a photo and not what "guess the mountain" promises).
 */
export const ANSWER_IDS = [
  'mount-everest',
  'k2',
  'denali',
  'matterhorn',
  'kilimanjaro',
  'mount-rainier',
  'mount-whitney',
  'half-dome',
  'fitz-roy',
  'aconcagua',
  'ama-dablam',
  'eiger-north-face',
  'torres-del-paine',
  'cerro-torre',
  'longs-peak',
  'angels-landing',
  'kalalau-trail',
  'huayna-picchu',
  'trolltunga',
  'tour-du-mont-blanc',
] as const;

/** Names as people say them in a guess (the photo set names a few by their famous face). */
export const DISPLAY_NAMES: Record<string, string> = {
  'eiger-north-face': 'Eiger',
};

/**
 * Famous peaks you can guess but that are never the answer (no photo yet).
 * Elevations in metres; they make the list a real choice.
 */
export const DECOYS: readonly SummitPlace[] = [
  { id: 'mount-fuji', name: 'Mount Fuji', elevationM: 3776, region: 'Honshu', country: 'Japan' },
  { id: 'mont-blanc', name: 'Mont Blanc', elevationM: 4806, region: 'Alps', country: 'France' },
  { id: 'grand-teton', name: 'Grand Teton', elevationM: 4199, region: 'Teton Range', country: 'USA' },
  { id: 'mount-hood', name: 'Mount Hood', elevationM: 3429, region: 'Cascades', country: 'USA' },
  { id: 'mount-shasta', name: 'Mount Shasta', elevationM: 4322, region: 'Cascades', country: 'USA' },
  { id: 'mount-st-helens', name: 'Mount St. Helens', elevationM: 2549, region: 'Cascades', country: 'USA' },
  { id: 'pikes-peak', name: 'Pikes Peak', elevationM: 4302, region: 'Rockies', country: 'USA' },
  { id: 'mount-washington', name: 'Mount Washington', elevationM: 1917, region: 'White Mountains', country: 'USA' },
  { id: 'mount-elbrus', name: 'Mount Elbrus', elevationM: 5642, region: 'Caucasus', country: 'Russia' },
  { id: 'mount-kenya', name: 'Mount Kenya', elevationM: 5199, region: 'Central Kenya', country: 'Kenya' },
  { id: 'aoraki', name: 'Aoraki / Mount Cook', elevationM: 3724, region: 'Southern Alps', country: 'New Zealand' },
  { id: 'mount-olympus', name: 'Mount Olympus', elevationM: 2918, region: 'Thessaly', country: 'Greece' },
  { id: 'annapurna', name: 'Annapurna', elevationM: 8091, region: 'Annapurna Massif', country: 'Nepal' },
  { id: 'lhotse', name: 'Lhotse', elevationM: 8516, region: 'Khumbu', country: 'Nepal' },
  { id: 'mount-logan', name: 'Mount Logan', elevationM: 5959, region: 'Saint Elias', country: 'Canada' },
  { id: 'mount-kinabalu', name: 'Mount Kinabalu', elevationM: 4095, region: 'Sabah', country: 'Malaysia' },
];

/** Summit or route high point, as [lat, lon]. Approximate to a few hundred metres. */
export const PLACE_COORDS: Record<string, readonly [number, number]> = {
  'ama-dablam': [27.8617, 86.8614],
  'half-dome': [37.7459, -119.5332],
  'angels-landing': [37.2692, -112.9479],
  'kalalau-trail': [22.17, -159.65],
  'mount-whitney': [36.5785, -118.2923],
  denali: [63.0692, -151.007],
  'dawn-wall': [37.734, -119.6377],
  'longs-peak': [40.255, -105.6151],
  'mount-rainier': [46.8523, -121.7603],
  k2: [35.8825, 76.5133],
  'mount-everest': [27.9881, 86.925],
  'eiger-north-face': [46.5776, 8.0053],
  matterhorn: [45.9763, 7.6586],
  'huayna-picchu': [-13.1547, -72.5463],
  'annapurna-circuit': [28.7953, 83.9381],
  'torres-del-paine': [-50.9423, -73.4068],
  'cerro-torre': [-49.293, -73.098],
  'fitz-roy': [-49.2714, -73.0431],
  'tour-du-mont-blanc': [45.8326, 6.8652],
  trolltunga: [60.124, 6.74],
  'mount-hua': [34.4833, 110.0833],
  kilimanjaro: [-3.0674, 37.3556],
  aconcagua: [-32.6532, -70.0109],
  'mount-fuji': [35.3606, 138.7274],
  'mont-blanc': [45.8326, 6.8652],
  'grand-teton': [43.741, -110.8024],
  'mount-hood': [45.3735, -121.6959],
  'mount-shasta': [41.4092, -122.1949],
  'mount-st-helens': [46.1914, -122.1956],
  'pikes-peak': [38.8405, -105.0442],
  'mount-washington': [44.2705, -71.3033],
  'mount-elbrus': [43.3499, 42.4453],
  'mount-kenya': [-0.1521, 37.3084],
  aoraki: [-43.595, 170.1418],
  'mount-olympus': [40.0859, 22.3583],
  annapurna: [28.5961, 83.8203],
  lhotse: [27.9617, 86.9333],
  'mount-logan': [60.567, -140.4055],
  'mount-kinabalu': [6.075, 116.5583],
};

/** The local calendar day, "YYYY-MM-DD". */
export function dayKey(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Whole days since 2026-01-01 for a "YYYY-MM-DD" key (calendar days, no time zones). */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round((Date.UTC(y!, m! - 1, d!) - Date.UTC(2026, 0, 1)) / 86_400_000);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Today's place. The list is shuffled once per pass (seeded by the pass
 * number), so every place comes up once before any repeats, and passes
 * don't follow the same order.
 */
export function placeFor<T extends { id: string }>(day: string, places: readonly T[]): T {
  const n = places.length;
  const index = dayNumber(day);
  const pass = Math.floor(index / n);
  const order = [...places].sort((a, b) => a.id.localeCompare(b.id));
  const random = mulberry32(pass * 7919 + 17);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order[((index % n) + n) % n]!;
}

/** "#7": the puzzle's number, counting from the first day. */
export function puzzleNumber(day: string): number {
  return dayNumber(day) + 1;
}

const R_MILES = 3958.8;

export function milesBetween(a: readonly [number, number], b: readonly [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing in degrees (0 = north), from a toward b. */
export function bearing(a: readonly [number, number], b: readonly [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0]));
  const x = Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) - Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export type CompassPoint = (typeof POINTS)[number];

export function compassPoint(degrees: number): CompassPoint {
  return POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8]!;
}

export interface GuessHint {
  correct: boolean;
  /** Feet higher (+) or lower (-) the answer is than your guess. Only when both are peaks. */
  elevationFt: number | null;
  miles: number;
  /** Which way to go from your guess to reach the answer. */
  direction: CompassPoint;
  sameCountry: boolean;
  /** Same kind of landmark (both waterfalls, say). */
  sameKind: boolean;
}

const FEET_PER_M = 3.28084;

export function hintFor(guess: SummitPlace, answer: SummitPlace): GuessHint {
  const from = coordsOf(guess);
  const to = coordsOf(answer);
  const miles = from && to ? milesBetween(from, to) : 0;
  return {
    correct: guess.id === answer.id,
    elevationFt: isPeak(guess) && isPeak(answer) ? Math.round((answer.elevationM! - guess.elevationM!) * FEET_PER_M) : null,
    miles: Math.round(miles),
    direction: from && to ? compassPoint(bearing(from, to)) : 'N',
    sameCountry: guess.country === answer.country,
    sameKind: kindOf(guess) === kindOf(answer),
  };
}

/** How much of the photo shows after this many wrong guesses: zoom and blur ease off each time. */
export function reveal(wrong: number, finished: boolean): { scale: number; blur: number } {
  if (finished) return { scale: 1, blur: 0 };
  const steps = [
    // The first look is a close-up with texture you can read, not a smear.
    { scale: 2.6, blur: 10 },
    { scale: 2.2, blur: 7 },
    { scale: 1.85, blur: 5 },
    { scale: 1.5, blur: 3 },
    { scale: 1.25, blur: 1.5 },
    { scale: 1.1, blur: 0 },
  ];
  return steps[Math.min(wrong, steps.length - 1)]!;
}

export type GameState = 'playing' | 'won' | 'lost';

export function stateOf(guesses: readonly string[], answerId: string): GameState {
  if (guesses.includes(answerId)) return 'won';
  return guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
}

/** A spoiler-free line to share: "Summit #331 · 3/6" (or X/6). */
export function shareLine(day: string, guesses: readonly string[], answerId: string): string {
  const state = stateOf(guesses, answerId);
  const score = state === 'won' ? String(guesses.indexOf(answerId) + 1) : 'X';
  return `Summit #${puzzleNumber(day)} · ${score}/${MAX_GUESSES}`;
}

/** Distance/country radar tone for a wrong guess: 'hot' (<150 mi), 'warm' (<800 mi or same country), or 'cold'. */
export function proximityTone(hint: GuessHint): 'hot' | 'warm' | 'cold' {
  if (hint.correct || hint.miles < 150) return 'hot';
  if (hint.miles < 800 || hint.sameCountry) return 'warm';
  return 'cold';
}

/** Spoiler-free emoji trail + URL for texting or sharing to group chats. */
export function shareGridText(
  day: string,
  guesses: readonly string[],
  answer: SummitPlace,
  places: readonly SummitPlace[],
): string {
  const squares = guesses
    .map((id) => {
      if (id === answer.id) return '🟩';
      const g = places.find((p) => p.id === id);
      if (!g) return '⬜';
      const tone = proximityTone(hintFor(g, answer));
      return tone === 'hot' ? '🟩' : tone === 'warm' ? '🟨' : '⬜';
    })
    .join('');
  return `Apex ${shareLine(day, guesses, answer.id)}\n${squares}\nhttps://hikeapex.com`;
}

export interface SummitClue {
  label: string;
  value: string;
  /** A sentence, shown on its own line rather than as a chip. */
  long?: boolean;
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Words that start half the list; the clue reveals them and hints the word after. */
const GENERIC_WORDS = new Set(['mount', 'mt', 'mont', 'monte', 'lake', 'lago', 'the', 'cerro', 'pico', 'great', 'el', 'la', 'old']);

/**
 * The last clue, so the sixth guess is never a blind one: generic leading
 * words in full, then the first letter of the word that matters.
 * "Mount Elbrus" → "Mount E… · 2 words", "Victoria Falls" → "V… · 2 words".
 */
export function nameShape(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  let i = 0;
  while (i < words.length - 1 && GENERIC_WORDS.has(words[i]!.toLowerCase())) i++;
  const lead = [...words.slice(0, i), `${words[i]!.charAt(0).toUpperCase()}…`].join(' ');
  return `${lead} · ${words.length} word${words.length === 1 ? '' : 's'}`;
}

/**
 * The hint ladder. Today's kind shows from the start; then, one per miss:
 * country, region (and height for a peak), a fact with every name blanked,
 * and before the last guess the first letter and word count. Everything
 * shows once the game is over.
 */
export function cluesFor(answer: SummitPlace, wrong: number, finished: boolean, fact?: string | null): SummitClue[] {
  const all = finished;
  const clues: SummitClue[] = [{ label: 'TODAY', value: KIND_LABEL[kindOf(answer)] }];
  if (all || wrong >= 1) clues.push({ label: 'COUNTRY', value: answer.country });
  if ((all || wrong >= 2) && answer.region) clues.push({ label: 'REGION', value: answer.region });
  if ((all || wrong >= 2) && isPeak(answer)) {
    clues.push({ label: 'HEIGHT', value: `${Math.round(answer.elevationM! * FEET_PER_M).toLocaleString('en-US')} ft` });
  }
  if ((all || wrong >= 3) && fact) {
    let redacted = fact;
    for (const name of [answer.name, ...(answer.aliases ?? [])].sort((a, b) => b.length - a.length)) {
      redacted = redacted.replace(new RegExp(escapeRe(name), 'gi'), 'this place');
    }
    clues.push({ label: 'CLUE', value: redacted, long: true });
  }
  if (!all && wrong >= MAX_GUESSES - 1) clues.push({ label: 'NAME', value: nameShape(answer.name) });
  return clues;
}

export interface RegionWindow {
  centerLat: number;
  centerLon: number;
  radiusMiles: number;
  zoom: number;
  label: string;
}

const REGION_STEPS = [
  { radiusMiles: 1600, zoom: 1.9 },
  { radiusMiles: 800, zoom: 3.1 },
  { radiusMiles: 350, zoom: 4.5 },
  { radiusMiles: 140, zoom: 5.9 },
  { radiusMiles: 50, zoom: 7.3 },
  { radiusMiles: 15, zoom: 8.8 },
] as const;

/**
 * Search region for the current miss count. Offset deterministically per day
 * so the answer isn't dead-center until the game ends.
 */
export function regionWindow(
  day: string,
  answer: SummitPlace,
  wrong: number,
  finished: boolean,
): RegionWindow | null {
  const coords = coordsOf(answer);
  if (!coords) return null;
  const [lat, lon] = coords;
  if (finished) {
    return { centerLat: lat, centerLon: lon, radiusMiles: 0, zoom: 10, label: 'Right here' };
  }
  const step = REGION_STEPS[Math.min(wrong, REGION_STEPS.length - 1)]!;
  const rand = mulberry32(dayNumber(day) * 7919 + wrong * 131 + 7);
  const angle = rand() * Math.PI * 2;
  const offsetMiles = step.radiusMiles * (0.2 + rand() * 0.35);
  const dLat = (offsetMiles * Math.sin(angle)) / 69;
  const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  const dLon = (offsetMiles * Math.cos(angle)) / (69 * cosLat);
  const centerLat = Math.max(-72, Math.min(72, lat + dLat));
  const centerLon = ((((lon + dLon) + 180) % 360) + 360) % 360 - 180;
  return {
    centerLat,
    centerLon,
    radiusMiles: step.radiusMiles,
    zoom: step.zoom,
    label: `Within ${step.radiusMiles.toLocaleString('en-US')} mi`,
  };
}

/** Mapbox Static URL with a shrinking search ring (or exact pin when finished). */
export function regionMapUrl(
  win: RegionWindow,
  token: string | undefined,
  dark: boolean,
  width = 600,
  height = 240,
): string | null {
  if (!token) return null;
  const style = dark ? 'mapbox/dark-v11' : 'mapbox/outdoors-v12';
  const stroke = dark ? 'D4A373' : '8B5E34';
  if (win.radiusMiles <= 0) {
    const pin = `pin-s+${stroke}(${win.centerLon.toFixed(4)},${win.centerLat.toFixed(4)})`;
    return `https://api.mapbox.com/styles/v1/${style}/static/${pin}/${win.centerLon.toFixed(4)},${win.centerLat.toFixed(4)},${win.zoom}/${width}x${height}@2x?access_token=${token}`;
  }
  const latDeg = win.radiusMiles / 69;
  const lonDeg = win.radiusMiles / (69 * Math.max(0.25, Math.cos((win.centerLat * Math.PI) / 180)));
  const ring: [number, number][] = [];
  for (let i = 0; i <= 36; i++) {
    const t = (i / 36) * Math.PI * 2;
    const pLat = Math.max(-85, Math.min(85, win.centerLat + latDeg * Math.sin(t)));
    const pLon = win.centerLon + lonDeg * Math.cos(t);
    ring.push([pLon, pLat]);
  }
  const encoded = encodeURIComponent(encodePolyline(ring));
  const overlay = `path-3+${stroke}-0.9+${stroke}-0.14(${encoded})`;
  return `https://api.mapbox.com/styles/v1/${style}/static/${overlay}/${win.centerLon.toFixed(4)},${win.centerLat.toFixed(4)},${win.zoom}/${width}x${height}@2x?access_token=${token}`;
}

export interface DailyStreak {
  current: number;
  best: number;
}

/** Days in a row with a win, ending today or yesterday; and the longest run. */
export function streakFrom(wonDays: readonly string[], today: string): DailyStreak {
  const days = new Set(wonDays);
  const back = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y!, m! - 1, d! - 1));
  };
  let cursor = days.has(today) ? today : back(today);
  let current = 0;
  while (days.has(cursor)) {
    current += 1;
    cursor = back(cursor);
  }
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of [...days].sort()) {
    run = prev && back(day) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { current, best: Math.max(best, current) };
}
