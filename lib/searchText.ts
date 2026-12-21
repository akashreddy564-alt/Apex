/**
 * Turns what a hiker typed into a search request. Pure, no network: the caller
 * tries `typed` as a place or trail name first and falls back to `request`, so
 * "Twin Falls" or "Hard Labor Creek" still work as names.
 */
import { cutText } from './cutText.ts';
import { US_STATES } from './placeLabel.ts';

export type Feature = 'summit' | 'waterfall' | 'lake';
/** At least `min`, at most `max`; either may be missing. */
export type Range = { min?: number; max?: number };
/** How the hiker asked the list to be ordered: "closest", "shortest", "longest", "steepest". */
export type Sort = 'closest' | 'shortest' | 'longest' | 'climb';
export type Filters = {
  feature?: Feature;
  effort?: 'easier' | 'moderate' | 'harder';
  shape?: 'loop' | 'out-and-back';
  /** The hike's length in metres (055). */
  lengthM?: Range;
  /** Climb in metres. */
  gainM?: Range;
  /** Estimated time in minutes, from length and climb. */
  minutes?: Range;
  sort?: Sort;
};
export type Unsupported =
  | 'dogs' | 'kids' | 'shade' | 'parking'
  | 'views' | 'water' | 'terrain' | 'season' | 'access' | 'activity' | 'crowds';

/** The filters 055's find_trails answers; trails_by_place (053) doesn't. */
export const hasSizeFilter = (f: Filters): boolean =>
  f.lengthM !== undefined || f.gainM !== undefined || f.minutes !== undefined || f.sort !== undefined || f.effort === 'moderate';

export interface SearchRequest {
  /** Lower case place words; null when the hiker's location (or only a state) is meant. */
  place: string | null;
  nearMe: boolean;
  radiusM: number | null;
  /**
   * The area was stated: a connecting word ("near Denver"), "near me" or a
   * distance. Without one ("Lake Trail", "Twin Lakes") the words may be a name.
   */
  explicit: boolean;
  filters: Filters;
}

/** What follows the connecting word, read as a place name: "hikes near Mammoth Lakes" isn't about lakes. */
export interface StatedPlace {
  /** "mammoth lakes", without the state. */
  place: string;
  /** With the state words kept: "mount washington". */
  full: string;
  /** The filters typed before the connecting word. */
  filters: Filters;
}

export interface ParsedSearch {
  /** The trimmed text as typed, for matching trail names. */
  name: string;
  /** Lower case, without leading or trailing filler, and without the state (kept when the state is the whole search). */
  typed: string;
  /** Like `typed`, with the words we can't filter on kept: "dog mountain". For matching a trail name in a state. */
  bare: string;
  /** "CO" */
  state: string | null;
  /** The search is just a state. */
  wholeState: boolean;
  /**
   * Like `typed`, but with any state words kept ("mount washington", "boulder colorado", "boulder co").
   * The caller tries `full` as an exact place or trail name first, then `typed` with `state`.
   * Equal to `typed` when no state was read.
   */
  full: string;
  /** Null when there are no request words. With a state and no place, the state is the area. */
  request: SearchRequest | null;
  /** Set with a request whose connecting word is followed by a possible place name. Try it before `request.place`. */
  stated?: StatedPlace;
  unsupported: Unsupported[];
}

const NAME_MAX = 60;
const MAX_RADIUS_M = 96_561; // 60 miles
const METRES_PER_MILE = 1609.344;

type Kind = 'word' | 'filler' | 'comma' | 'state' | 'here' | 'distance' | 'feature' | 'effort' | 'shape' | 'unsupported' | 'measure';

/** One word, or a phrase such as "near me", read from the text. */
interface Item {
  kind: Kind;
  text: string;
  /** The word as typed, before lower-casing: "IN" is Indiana, "in" is not. */
  raw?: string;
  feature?: Feature;
  /** A singular feature word ("falls", "lake") is a name until the text around it says otherwise. */
  weak?: boolean;
  effort?: 'easier' | 'moderate' | 'harder';
  shape?: 'loop' | 'out-and-back';
  metres?: number;
  unsupported?: Unsupported;
  /** Length, climb, time or sort ("under 5 miles", "flat", "longest"). */
  measure?: Pick<Filters, 'lengthM' | 'gainM' | 'minutes' | 'sort'>;
  /** "under 5 miles", "half day": never part of a place name. Single words like "short" or "flat" stay in the name text. */
  numeric?: boolean;
}

const FILLER = new Set([
  'trail', 'trails', 'hike', 'hikes', 'hiking', 'best', 'good', 'popular', 'top', 'in', 'near', 'around', 'within',
  // Praise and glue that say nothing to filter on ("beautiful hikes with views").
  // Not "great", "nice", "cool" or "pretty": Great Falls, Cool Springs, Pretty Boy Reservoir.
  'with', 'for', 'and', 'beautiful', 'amazing', 'awesome', 'gorgeous', 'epic',
  'favorite', 'favourite',
]);
const CONNECTORS = new Set(['in', 'near', 'around', 'within']);

/** Phrases and words that mean something; the longest phrase is tried first. */
const PHRASES: Record<string, Omit<Item, 'text'>> = {
  'near me': { kind: 'here' },
  'around me': { kind: 'here' },
  nearby: { kind: 'here' },
  'close by': { kind: 'here' },

  waterfalls: { kind: 'feature', feature: 'waterfall' },
  waterfall: { kind: 'feature', feature: 'waterfall', weak: true },
  falls: { kind: 'feature', feature: 'waterfall', weak: true },
  peaks: { kind: 'feature', feature: 'summit' },
  peak: { kind: 'feature', feature: 'summit', weak: true },
  summits: { kind: 'feature', feature: 'summit' },
  summit: { kind: 'feature', feature: 'summit', weak: true },
  'mountain top': { kind: 'feature', feature: 'summit', weak: true },
  lakes: { kind: 'feature', feature: 'lake' },
  lake: { kind: 'feature', feature: 'lake', weak: true },

  easy: { kind: 'effort', effort: 'easier' },
  easier: { kind: 'effort', effort: 'easier' },
  beginner: { kind: 'effort', effort: 'easier' },
  hard: { kind: 'effort', effort: 'harder' },
  harder: { kind: 'effort', effort: 'harder' },
  challenging: { kind: 'effort', effort: 'harder' },
  steep: { kind: 'effort', effort: 'harder' },

  'the best': { kind: 'filler' },
  'most popular': { kind: 'filler' },
  'day hike': { kind: 'filler' },
  'day hikes': { kind: 'filler' },
  'bucket list': { kind: 'filler' },
  'must do': { kind: 'filler' },

  moderate: { kind: 'effort', effort: 'moderate' },
  intermediate: { kind: 'effort', effort: 'moderate' },
  medium: { kind: 'effort', effort: 'moderate' },
  strenuous: { kind: 'effort', effort: 'harder' },
  difficult: { kind: 'effort', effort: 'harder' },
  tough: { kind: 'effort', effort: 'harder' },
  advanced: { kind: 'effort', effort: 'harder' },
  expert: { kind: 'effort', effort: 'harder' },
  easiest: { kind: 'effort', effort: 'easier' },
  beginners: { kind: 'effort', effort: 'easier' },
  'beginner friendly': { kind: 'effort', effort: 'easier' },
  gentle: { kind: 'effort', effort: 'easier' },

  // Length, climb and time in words (055). Short is under 3 miles, long over 8.
  short: { kind: 'measure', measure: { lengthM: { max: 4828 } } },
  shorter: { kind: 'measure', measure: { lengthM: { max: 4828 } } },
  long: { kind: 'measure', measure: { lengthM: { min: 12875 } } },
  longer: { kind: 'measure', measure: { lengthM: { min: 12875 } } },
  quick: { kind: 'measure', measure: { minutes: { max: 90 } } },
  'half day': { kind: 'measure', numeric: true, measure: { minutes: { min: 180, max: 330 } } },
  'full day': { kind: 'measure', numeric: true, measure: { minutes: { min: 300 } } },
  'all day': { kind: 'measure', numeric: true, measure: { minutes: { min: 300 } } },
  flat: { kind: 'measure', measure: { gainM: { max: 100 } } },
  'no elevation': { kind: 'measure', numeric: true, measure: { gainM: { max: 100 } } },
  'little elevation': { kind: 'measure', numeric: true, measure: { gainM: { max: 100 } } },
  'not steep': { kind: 'measure', numeric: true, measure: { gainM: { max: 150 } } },
  'no hills': { kind: 'measure', numeric: true, measure: { gainM: { max: 100 } } },
  'big climb': { kind: 'measure', numeric: true, measure: { gainM: { min: 600 } } },
  'lots of elevation': { kind: 'measure', numeric: true, measure: { gainM: { min: 600 } } },
  'lots of climbing': { kind: 'measure', numeric: true, measure: { gainM: { min: 600 } } },
  'elevation gain': { kind: 'measure', numeric: true, measure: { gainM: { min: 450 } } },
  closest: { kind: 'measure', measure: { sort: 'closest' } },
  nearest: { kind: 'measure', measure: { sort: 'closest' } },
  shortest: { kind: 'measure', measure: { sort: 'shortest' } },
  longest: { kind: 'measure', measure: { sort: 'longest' } },
  steepest: { kind: 'measure', measure: { sort: 'climb' } },
  hardest: { kind: 'effort', effort: 'harder' },
  'most elevation': { kind: 'measure', numeric: true, measure: { sort: 'climb' } },
  'most climbing': { kind: 'measure', numeric: true, measure: { sort: 'climb' } },
  'biggest climb': { kind: 'measure', numeric: true, measure: { sort: 'climb' } },

  loop: { kind: 'shape', shape: 'loop' },
  loops: { kind: 'shape', shape: 'loop' },
  'out and back': { kind: 'shape', shape: 'out-and-back' },

  'dog friendly': { kind: 'unsupported', unsupported: 'dogs' },
  dogs: { kind: 'unsupported', unsupported: 'dogs' },
  dog: { kind: 'unsupported', unsupported: 'dogs' },
  'kid friendly': { kind: 'unsupported', unsupported: 'kids' },
  kids: { kind: 'unsupported', unsupported: 'kids' },
  kid: { kind: 'unsupported', unsupported: 'kids' },
  'stroller friendly': { kind: 'unsupported', unsupported: 'kids' },
  strollers: { kind: 'unsupported', unsupported: 'kids' },
  stroller: { kind: 'unsupported', unsupported: 'kids' },
  shade: { kind: 'unsupported', unsupported: 'shade' },
  shady: { kind: 'unsupported', unsupported: 'shade' },
  shaded: { kind: 'unsupported', unsupported: 'shade' },
  parking: { kind: 'unsupported', unsupported: 'parking' },

  // What a hiker looks for that Apex has no data on yet: noted, never a place name.
  // A singular word ("canyon", "beach") is weak: part of a name unless it reads as a kind of hike.
  views: { kind: 'unsupported', unsupported: 'views' },
  scenic: { kind: 'unsupported', unsupported: 'views' },
  vistas: { kind: 'unsupported', unsupported: 'views' },
  viewpoints: { kind: 'unsupported', unsupported: 'views' },
  overlooks: { kind: 'unsupported', unsupported: 'views' },
  sunset: { kind: 'unsupported', unsupported: 'views', weak: true },
  sunrise: { kind: 'unsupported', unsupported: 'views', weak: true },
  'ocean views': { kind: 'unsupported', unsupported: 'views' },
  'mountain views': { kind: 'unsupported', unsupported: 'views' },
  'great views': { kind: 'unsupported', unsupported: 'views' },
  'best views': { kind: 'unsupported', unsupported: 'views' },
  panoramic: { kind: 'unsupported', unsupported: 'views' },
  view: { kind: 'unsupported', unsupported: 'views', weak: true },
  vista: { kind: 'unsupported', unsupported: 'views', weak: true },
  overlook: { kind: 'unsupported', unsupported: 'views', weak: true },
  viewpoint: { kind: 'unsupported', unsupported: 'views', weak: true },
  beaches: { kind: 'unsupported', unsupported: 'water' },
  coast: { kind: 'unsupported', unsupported: 'water', weak: true },
  coastal: { kind: 'unsupported', unsupported: 'water', weak: true },
  ocean: { kind: 'unsupported', unsupported: 'water', weak: true },
  oceanfront: { kind: 'unsupported', unsupported: 'water', weak: true },
  rivers: { kind: 'unsupported', unsupported: 'water' },
  creeks: { kind: 'unsupported', unsupported: 'water' },
  streams: { kind: 'unsupported', unsupported: 'water' },
  swimming: { kind: 'unsupported', unsupported: 'water' },
  'swimming holes': { kind: 'unsupported', unsupported: 'water' },
  'swimming hole': { kind: 'unsupported', unsupported: 'water' },
  waterfront: { kind: 'unsupported', unsupported: 'water' },
  lakeside: { kind: 'unsupported', unsupported: 'water', weak: true },
  riverside: { kind: 'unsupported', unsupported: 'water', weak: true },
  beach: { kind: 'unsupported', unsupported: 'water', weak: true },
  river: { kind: 'unsupported', unsupported: 'water', weak: true },
  creek: { kind: 'unsupported', unsupported: 'water', weak: true },
  stream: { kind: 'unsupported', unsupported: 'water', weak: true },
  canyons: { kind: 'unsupported', unsupported: 'terrain' },
  'slot canyons': { kind: 'unsupported', unsupported: 'terrain' },
  forests: { kind: 'unsupported', unsupported: 'terrain' },
  caves: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  deserts: { kind: 'unsupported', unsupported: 'terrain' },
  meadows: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  glaciers: { kind: 'unsupported', unsupported: 'terrain' },
  'old growth': { kind: 'unsupported', unsupported: 'terrain' },
  redwoods: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  'rock formations': { kind: 'unsupported', unsupported: 'terrain' },
  hoodoos: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  'sand dunes': { kind: 'unsupported', unsupported: 'terrain', weak: true },
  dunes: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  canyon: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  'slot canyon': { kind: 'unsupported', unsupported: 'terrain', weak: true },
  forest: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  cave: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  desert: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  meadow: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  glacier: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  arch: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  arches: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  redwood: { kind: 'unsupported', unsupported: 'terrain', weak: true },
  'hot springs': { kind: 'unsupported', unsupported: 'terrain', weak: true },
  'hot spring': { kind: 'unsupported', unsupported: 'terrain', weak: true },
  wildflowers: { kind: 'unsupported', unsupported: 'season' },
  'fall colors': { kind: 'unsupported', unsupported: 'season' },
  'fall colours': { kind: 'unsupported', unsupported: 'season' },
  'fall foliage': { kind: 'unsupported', unsupported: 'season' },
  foliage: { kind: 'unsupported', unsupported: 'season' },
  winter: { kind: 'unsupported', unsupported: 'season', weak: true },
  snow: { kind: 'unsupported', unsupported: 'season', weak: true },
  snowshoe: { kind: 'unsupported', unsupported: 'season', weak: true },
  snowshoeing: { kind: 'unsupported', unsupported: 'season' },
  'spring flowers': { kind: 'unsupported', unsupported: 'season' },
  autumn: { kind: 'unsupported', unsupported: 'season', weak: true },
  wildflower: { kind: 'unsupported', unsupported: 'season', weak: true },
  paved: { kind: 'unsupported', unsupported: 'access' },
  wheelchair: { kind: 'unsupported', unsupported: 'access' },
  'wheelchair accessible': { kind: 'unsupported', unsupported: 'access' },
  accessible: { kind: 'unsupported', unsupported: 'access' },
  ada: { kind: 'unsupported', unsupported: 'access' },
  'handicap accessible': { kind: 'unsupported', unsupported: 'access' },
  camping: { kind: 'unsupported', unsupported: 'activity' },
  campsites: { kind: 'unsupported', unsupported: 'activity' },
  backpacking: { kind: 'unsupported', unsupported: 'activity' },
  backpack: { kind: 'unsupported', unsupported: 'activity', weak: true },
  fishing: { kind: 'unsupported', unsupported: 'activity' },
  birding: { kind: 'unsupported', unsupported: 'activity' },
  'bird watching': { kind: 'unsupported', unsupported: 'activity' },
  biking: { kind: 'unsupported', unsupported: 'activity' },
  'mountain biking': { kind: 'unsupported', unsupported: 'activity' },
  bikes: { kind: 'unsupported', unsupported: 'activity', weak: true },
  horses: { kind: 'unsupported', unsupported: 'activity', weak: true },
  horseback: { kind: 'unsupported', unsupported: 'activity' },
  'horseback riding': { kind: 'unsupported', unsupported: 'activity' },
  running: { kind: 'unsupported', unsupported: 'activity', weak: true },
  'trail running': { kind: 'unsupported', unsupported: 'activity' },
  'cross country skiing': { kind: 'unsupported', unsupported: 'activity' },
  quiet: { kind: 'unsupported', unsupported: 'crowds', weak: true },
  uncrowded: { kind: 'unsupported', unsupported: 'crowds' },
  'less crowded': { kind: 'unsupported', unsupported: 'crowds' },
  'not crowded': { kind: 'unsupported', unsupported: 'crowds' },
  secluded: { kind: 'unsupported', unsupported: 'crowds' },
  'hidden gem': { kind: 'unsupported', unsupported: 'crowds' },
  'hidden gems': { kind: 'unsupported', unsupported: 'crowds' },
  solitude: { kind: 'unsupported', unsupported: 'crowds' },
  empty: { kind: 'unsupported', unsupported: 'crowds', weak: true },
};

const STATE_CODES = new Set(Object.values(US_STATES));
/** Two-letter codes that are also English words: a state only after a comma, or in capitals after a name, after in or near, or alone. */
const CODE_WORDS = new Set(['in', 'or', 'me', 'hi', 'ok', 'oh']);
/** "LA" is Los Angeles, except after one of these (its 40 or so largest and best-known towns) or a comma. */
const LOUISIANA_TOWNS = new RegExp(`(^| )(${[
  'abbeville', 'alexandria', 'bastrop', 'baton rouge', 'bogalusa', 'bossier city', 'breaux bridge', 'chalmette', 'covington', 'crowley',
  'denham springs', 'deridder', 'eunice', 'gonzales', 'grand isle', 'gretna', 'hammond', 'harvey', 'houma', 'jennings', 'kenner', 'lafayette',
  'lake charles', 'laplace', 'leesville', 'madisonville', 'mandeville', 'marrero', 'metairie', 'minden', 'monroe', 'morgan city', 'natchitoches',
  'new iberia', 'new orleans', 'opelousas', 'pineville', 'ponchatoula', 'ruston', 'shreveport', 'slidell', 'st\\.? francisville', 'sulphur',
  'thibodaux', 'west monroe', 'winnfield', 'zachary',
].join('|')})$`);

const DISTANCE_UNITS: Record<string, number> = { mile: METRES_PER_MILE, miles: METRES_PER_MILE, mi: METRES_PER_MILE, km: 1000 };

/** Straight apostrophes, commas as their own word, split on spaces; case kept. */
function toWords(text: string): string[] {
  return text
    .replace(/[‘’ʼ]/g, "'")
    .replace(/-friendly/g, ' friendly')
    // Numbers: "2,000ft" is "2000 ft", "3-5mi" is "3 to 5 mi", "5-mile" is "5 mile", "5+ miles" is "over 5 miles".
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/(\d+(?:\.\d+)?)\s*(?:-|–|—)\s*(\d+(?:\.\d+)?)/g, '$1 to $2')
    .replace(/(\d+(?:\.\d+)?)\+\s*/g, 'over $1 ')
    .replace(/(\d)-(?=[a-z])/gi, '$1 ')
    .replace(/(\d)(mi|miles?|km|ft|feet|hrs?|hours?|h|mins?|minutes?)\b/gi, '$1 $2')
    .replace(/,/g, ' , ')
    .split(/\s+/)
    .filter(Boolean);
}

/** "within 20 miles of": the radius in metres and how many words it used. */
function readDistance(words: string[], i: number): { metres: number; used: number } | null {
  if (words[i] !== 'within' || !/^\d+(\.\d+)?$/.test(words[i + 1] ?? '')) return null;
  const perUnit = DISTANCE_UNITS[words[i + 2] ?? ''];
  if (!perUnit) return null;
  const metres = Math.min(Math.round(Number(words[i + 1]) * perUnit), MAX_RADIUS_M);
  return { metres, used: words[i + 3] === 'of' ? 4 : 3 };
}

// --- Length, climb and time with numbers (055) --------------------------------

type Unit = { kind: 'length' | 'gain' | 'time'; per: number };
const UNITS: Record<string, Unit> = {
  mi: { kind: 'length', per: METRES_PER_MILE }, mile: { kind: 'length', per: METRES_PER_MILE }, miles: { kind: 'length', per: METRES_PER_MILE },
  km: { kind: 'length', per: 1000 }, kilometer: { kind: 'length', per: 1000 }, kilometers: { kind: 'length', per: 1000 },
  kilometre: { kind: 'length', per: 1000 }, kilometres: { kind: 'length', per: 1000 },
  ft: { kind: 'gain', per: 0.3048 }, feet: { kind: 'gain', per: 0.3048 }, foot: { kind: 'gain', per: 0.3048 },
  hour: { kind: 'time', per: 60 }, hours: { kind: 'time', per: 60 }, hr: { kind: 'time', per: 60 }, hrs: { kind: 'time', per: 60 },
  h: { kind: 'time', per: 60 }, minute: { kind: 'time', per: 1 }, minutes: { kind: 'time', per: 1 }, min: { kind: 'time', per: 1 },
  mins: { kind: 'time', per: 1 },
};
const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15, twenty: 20, half: 0.5,
};
const AT_MOST = ['under', 'below', 'less than', 'shorter than', 'no more than', 'not more than', 'at most', 'up to', 'max', 'maximum', 'fewer than', 'within'];
const AT_LEAST = ['over', 'above', 'more than', 'longer than', 'at least', 'min', 'minimum', 'greater than'];
const ABOUT = ['about', 'around', 'roughly', 'approximately', 'approx', '~'];
/** What may follow feet: "2000 ft of elevation gain". */
const GAIN_WORDS = ['of elevation gain', 'of elevation', 'elevation gain', 'of gain', 'of climbing', 'of climb', 'gain', 'elevation', 'climb', 'vertical', 'up'];

/** "5", "2.5", "2k" (for feet); number words only where `words` is true ("under two miles", never "Two Mile Hollow"). */
function readNumber(word: string | undefined, words: boolean): number | null {
  if (!word) return null;
  const k = /^(\d+(?:\.\d+)?)k$/.exec(word);
  if (k) return Number(k[1]) * 1000;
  if (/^\d+(\.\d+)?$/.test(word)) return Number(word);
  return words && word in NUMBER_WORDS ? NUMBER_WORDS[word]! : null;
}

function startsWithAny(words: string[], i: number, phrases: string[]): number {
  for (const phrase of phrases) {
    const parts = phrase.split(' ');
    if (parts.every((part, j) => words[i + j] === part)) return parts.length;
  }
  return 0;
}

/** A range around a number: a little either side, as a hiker means "a 5 mile hike". */
function around(value: number, kind: Unit['kind']): Range {
  // A mile is 1609 m: a 5 mile hike is 4 to 6 miles, never less than half a mile either side.
  const slack = kind === 'length' ? Math.max(value * 0.2, 800) : value * 0.25;
  return { min: Math.max(0, Math.round(value - slack)), max: Math.round(value + slack) };
}

function patchOf(kind: Unit['kind'], range: Range): Item['measure'] {
  return kind === 'length' ? { lengthM: range } : kind === 'gain' ? { gainM: range } : { minutes: range };
}

/**
 * "under 5 miles", "over 2000 ft of gain", "3 to 5 mi", "between 2 and 4 hours",
 * "about 6 miles", "5 mile", "2 hour", "half day": a filter and how many words it used.
 * "within 20 miles" stays a radius (readDistance), and so does "10 miles from Denver".
 */
function readMeasure(words: string[], i: number): { item: Item; used: number } | null {
  let j = i;
  let mode: 'max' | 'min' | 'about' | 'between' | 'bare' = 'bare';
  const max = startsWithAny(words, j, AT_MOST);
  const min = max ? 0 : startsWithAny(words, j, AT_LEAST);
  const about = max || min ? 0 : startsWithAny(words, j, ABOUT);
  if (max) [mode, j] = ['max', j + max];
  else if (min) [mode, j] = ['min', j + min];
  else if (about) [mode, j] = ['about', j + about];
  else if (words[j] === 'between') [mode, j] = ['between', j + 1];

  // "half an hour", "an hour and a half" are rare enough to read as an hour.
  if (words[j] === 'half' && (words[j + 1] === 'an' || words[j + 1] === 'a') && words[j + 2] && UNITS[words[j + 2]!]?.kind === 'time') {
    j += 1;
  }
  const first = readNumber(words[j], mode !== 'bare' || UNITS[words[j + 1] ?? '']?.kind === 'time');
  if (first === null) return null;
  j += 1;
  let second: number | null = null;
  if (words[j] === 'to' || words[j] === 'and' || words[j] === 'or') {
    second = readNumber(words[j + 1], true);
    if (second !== null) j += 2;
  }
  const unit = UNITS[words[j] ?? ''];
  if (!unit) return null;
  // "within 20 miles" is a radius; so is "20 miles from" or "of".
  if (words[i] === 'within' && unit.kind === 'length') return null;
  if (mode === 'bare' && unit.kind === 'length' && ['from', 'of', 'away', 'outside'].includes(words[j + 1] ?? '')) return null;
  j += 1;
  if (unit.kind === 'gain') j += startsWithAny(words, j, GAIN_WORDS);
  // "5 miles long", "6 mile round trip". A "loop" after it stays the shape.
  else if (unit.kind === 'length') j += startsWithAny(words, j, ['long', 'round trip', 'roundtrip']);

  const a = first * unit.per;
  const b = second === null ? null : second * unit.per;
  let range: Range;
  if (b !== null) range = { min: Math.round(Math.min(a, b)), max: Math.round(Math.max(a, b)) };
  else if (mode === 'max') range = { max: Math.round(a) };
  else if (mode === 'min') range = { min: Math.round(a) };
  else range = around(a, unit.kind);
  const text = words.slice(i, j).join(' ');
  return { item: { kind: 'measure', text, measure: patchOf(unit.kind, range), numeric: true }, used: j - i };
}

/** The words, with the meaningful phrases picked out. */
function readItems(rawWords: string[]): Item[] {
  const words = rawWords.map((word) => word.toLowerCase());
  const items: Item[] = [];
  let i = 0;
  while (i < words.length) {
    const distance = readDistance(words, i);
    if (distance) {
      items.push({ kind: 'distance', text: words.slice(i, i + distance.used).join(' '), metres: distance.metres });
      i += distance.used;
      continue;
    }
    const measure = readMeasure(words, i);
    if (measure) {
      items.push(measure.item);
      i += measure.used;
      continue;
    }
    let item: Item | null = null;
    for (const length of [3, 2, 1]) {
      const text = words.slice(i, i + length).join(' ');
      const phrase = words.length - i >= length ? PHRASES[text] : undefined;
      // "trails near ME" is Maine. With "NEAR" in capitals too, it's near me.
      const maine =
        phrase?.kind === 'here' && rawWords[i + length - 1] === 'ME' && rawWords.slice(i, i + length - 1).some((word) => /[a-z]/.test(word));
      if (phrase && !maine) {
        item = { ...phrase, text };
        i += length;
        break;
      }
    }
    if (!item) {
      const text = words[i++];
      item = { kind: text === ',' ? 'comma' : FILLER.has(text) ? 'filler' : 'word', text, raw: rawWords[i - 1] };
    }
    items.push(item);
  }
  return items;
}

const isWordLike = (item: Item) =>
  item.kind === 'word' || ((item.kind === 'feature' || item.kind === 'unsupported') && item.weak === true);

/** Marks a state at the end ("boulder colorado", "boulder, co"); returns its code. */
function takeState(items: Item[]): string | null {
  readInAsIndiana(items);
  let end = items.length - 1;
  // A weak word at the end ("Indiana Dunes") may be a name, so it isn't skipped.
  while (end >= 0 && ['filler', 'unsupported', 'comma'].includes(items[end].kind) && !items[end].weak) end--;
  if (end < 0 || !isWordLike(items[end])) return null;

  let start = end;
  while (start > 0 && end - start < 2 && isWordLike(items[start - 1])) start--;
  for (let first = start; first <= end; first++) {
    const text = items.slice(first, end + 1).map((it) => it.text).join(' ');
    const code = US_STATES[text] ?? codeAfterWord(items, first, end, text);
    if (code) {
      for (let i = first; i <= end; i++) items[i].kind = 'state';
      return code;
    }
  }
  return null;
}

/** A last "in" is filler, except after a comma ("Gary, in") or in capitals after a word ("Gary IN"), after in or near, or alone. */
function readInAsIndiana(items: Item[]) {
  const last = items[items.length - 1];
  const before = items[items.length - 2];
  if (last?.kind !== 'filler' || last.text !== 'in') return;
  if (before?.kind === 'comma' || (last.raw === 'IN' && (!before || isWordLike(before) || isInOrNear(before)))) last.kind = 'word';
}

const isInOrNear = (item: Item) => item.kind === 'filler' && CONNECTORS.has(item.text);

/**
 * "co" counts after a comma, or as the last word after a name ("boulder co").
 * In capitals it also counts alone, after in or near, and after words that
 * aren't a name ("easy hikes MT"); a code that is a word, only alone or after in or near.
 */
function codeAfterWord(items: Item[], first: number, end: number, text: string): string | null {
  const code = text.toUpperCase();
  if (first !== end || !STATE_CODES.has(code)) return null;
  const before = items[first - 1];
  if (before?.kind === 'comma') return code;
  const capitals = items[first].raw === code;
  const isWord = CODE_WORDS.has(text);
  if (before && isWordLike(before)) {
    if (capitals && code === 'LA') return LOUISIANA_TOWNS.test(items.slice(0, first).map((it) => it.text).join(' ')) ? 'LA' : 'CA';
    return capitals || !isWord ? code : null;
  }
  if (!capitals || code === 'LA') return null;
  if (isWord) return items.length === 1 || (before && isInOrNear(before)) ? code : null;
  return before?.kind === 'here' ? null : code;
}

/** "LA" on its own ("hikes near LA") is Los Angeles; in "LA Jolla" it is part of a name. */
function spellLosAngeles(items: Item[]) {
  items.forEach((item, i) => {
    const beside = [items[i - 1], items[i + 1]].some((it) => it && isWordLike(it));
    if (item.kind === 'word' && item.raw === 'LA' && !beside) item.text = 'los angeles';
  });
}

/** "waterfall hikes", "lake trails": as good as a plural. After a name ("Standley Lake Trails") only "waterfall" is, which is rarely part of one. */
function readsAsPlural(items: Item[], i: number): boolean {
  if (!['hikes', 'trails'].includes(items[i + 1]?.text ?? '')) return false;
  const before = items[i - 1];
  return items[i]!.text === 'waterfall' || !before || !isWordLike(before);
}

/**
 * Singular feature words become request words only before near, in, around, within or near me
 * ("waterfall hikes near" too), when they read as a plural, or when nothing else is left.
 */
function settleSingularFeatures(items: Item[]) {
  const hasPlainWords = items.some((item) => item.kind === 'word');
  items.forEach((item, i) => {
    if (item.kind !== 'feature' || !item.weak) return;
    const next = items.slice(i + 1).find((it) => it.kind !== 'filler' || CONNECTORS.has(it.text));
    const followed = !!next && (next.kind === 'here' || isConnector(next));
    if (!followed && !readsAsPlural(items, i) && hasPlainWords) item.kind = 'word';
  });
}

const HIKE_WORDS = new Set(['hikes', 'hike', 'hiking', 'trails', 'walks', 'walk', 'trips', 'spots', 'areas']);

/**
 * "canyon hikes in Utah", "beach walks", "sunset hikes near LA": a weak word
 * that reads as a kind of hike is something Apex has no data on yet. Anywhere
 * else ("Bear Canyon Trail", "Sunrise", "Indiana Dunes") it's part of a name.
 */
/** Words that are a size only before a kind of hike: "long hikes", not Long Lake, Short Hills or Flat Rock. */
const WEAK_SIZES = new Set(['short', 'shorter', 'long', 'longer', 'flat', 'quick']);

function settleWeakUnsupported(items: Item[]) {
  items.forEach((item, i) => {
    if (item.kind !== 'measure' || !WEAK_SIZES.has(item.text)) return;
    const next = items.slice(i + 1).find((it) => it.kind !== 'comma');
    const describes =
      !!next &&
      (HIKE_WORDS.has(next.text) || next.kind === 'here' || isConnector(next) ||
        (['feature', 'unsupported'].includes(next.kind) && !next.weak) ||
        ['effort', 'shape', 'measure'].includes(next.kind) || next.text === 'and');
    if (!describes) {
      item.kind = 'word';
      delete item.measure;
    }
  });
  items.forEach((item, i) => {
    if (item.kind !== 'unsupported' || !item.weak) return;
    let k = i + 1;
    while (items[k] && items[k]!.kind === 'unsupported') k++;
    const next = items[k];
    const kindOfHike = !!next && (HIKE_WORDS.has(next.text) || next.kind === 'here' || isConnector(next));
    if (!kindOfHike) {
      item.kind = 'word';
      delete item.unsupported;
    }
  });
}

function firstOf<K extends keyof Item>(items: Item[], kind: Kind, key: K): Item[K] | undefined {
  return items.find((item) => item.kind === kind)?.[key];
}

function readFilters(items: Item[]): Filters {
  const filters: Filters = {};
  const feature = firstOf(items, 'feature', 'feature');
  const effort = firstOf(items, 'effort', 'effort');
  const shape = firstOf(items, 'shape', 'shape');
  if (feature) filters.feature = feature;
  if (effort) filters.effort = effort;
  if (shape) filters.shape = shape;
  for (const item of items) {
    if (item.kind !== 'measure' || !item.measure) continue;
    const m = item.measure;
    if (m.lengthM && !filters.lengthM) filters.lengthM = m.lengthM;
    if (m.gainM && !filters.gainM) filters.gainM = m.gainM;
    if (m.minutes && !filters.minutes) filters.minutes = m.minutes;
    if (m.sort && !filters.sort) filters.sort = m.sort;
  }
  return filters;
}

const isConnector = (item: Item) => item.kind === 'distance' || (item.kind === 'filler' && CONNECTORS.has(item.text));

function buildRequest(items: Item[], state: string | null): SearchRequest | null {
  const filters = readFilters(items);
  const here = items.some((item) => item.kind === 'here');
  const radiusM = firstOf(items, 'distance', 'metres') ?? null;
  if (Object.keys(filters).length === 0 && !here && radiusM === null) return null;

  const words = items.filter((item) => item.kind === 'word').map((item) => item.text);
  const place = here || words.length === 0 ? null : words.join(' ');
  const explicit = here || items.some(isConnector);
  return { place, nearMe: here || (place === null && state === null), radiusM, explicit, filters };
}

/** What is left to try as a name: no unsupported phrases unless asked, no commas, no filler at either end. */
function buildTyped(items: Item[], keepState: boolean, keepUnsupported = false): string {
  const kept = items.filter(
    (item) =>
      item.kind !== 'comma' &&
      !(item.kind === 'measure' && item.numeric) &&
      (keepUnsupported || item.kind !== 'unsupported') &&
      (keepState || item.kind !== 'state'),
  );
  const edge = (item: Item) => item.kind === 'filler' || item.kind === 'here';
  let start = 0;
  let end = kept.length;
  while (start < end && edge(kept[start])) start++;
  while (end > start && edge(kept[end - 1])) end--;
  return kept.slice(start, end).map((item) => item.text).join(' ');
}

/** The place after the last connecting word that has one. Request words alone ("near lakes") need a state to be a place. */
function buildStated(items: Item[]): StatedPlace | undefined {
  if (items.some((item) => item.kind === 'here')) return undefined;
  for (let i = items.length - 1; i >= 0; i--) {
    if (!isConnector(items[i])) continue;
    const after = items.slice(i + 1).filter((item) => item.kind !== 'distance');
    const place = buildTyped(after, false);
    if (place && after.some((item) => item.kind === 'word' || item.kind === 'state')) {
      return { place, full: buildTyped(after, true), filters: readFilters(items.slice(0, i)) };
    }
  }
  return undefined;
}

function buildName(text: string): string {
  return cutText(text.replace(/\s+/g, ' ').trim(), NAME_MAX).trim();
}

export function parseSearch(text: string): ParsedSearch {
  const items = readItems(toWords(text));
  const state = takeState(items);
  settleWeakUnsupported(items);
  const unsupported = [...new Set(items.flatMap((item) => (item.kind === 'unsupported' && item.unsupported ? [item.unsupported] : [])))];
  spellLosAngeles(items);
  settleSingularFeatures(items);

  const request = buildRequest(items, state);
  const stated = request ? buildStated(items) : undefined;
  const wholeState = state !== null && request === null && !items.some((item) => item.kind === 'word');
  return {
    name: buildName(text),
    typed: buildTyped(items, wholeState),
    bare: buildTyped(items, wholeState, true),
    full: buildTyped(items, true),
    state,
    wholeState,
    request,
    ...(stated && { stated }),
    unsupported,
  };
}
