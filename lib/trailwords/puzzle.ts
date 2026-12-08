/**
 * Trail Words: a daily word search. Eight outdoor words hidden in a 9×9 grid,
 * across, down or diagonal, some backwards. Same date, same puzzle for
 * everyone. Pure, so node tests can run it.
 */
import { rngFor } from '../daily/random.ts';

export const SIZE = 9;
export const WORD_COUNT = 8;

/**
 * The word list, 4–9 letters so every one fits the grid with room to cross.
 * No word sits inside another (SUMMIT in SUMMITS), or finding one finds both;
 * the filter below drops any later word that would.
 */
const RAW_WORDS = [
  'SUMMIT', 'RIDGE', 'TRAIL', 'CAIRN', 'BLAZE', 'SADDLE', 'CANYON', 'MEADOW', 'GLACIER', 'BOULDER',
  'CREEK', 'FOREST', 'PINE', 'CEDAR', 'ASPEN', 'BOOTS', 'COMPASS', 'LANTERN', 'CAMPFIRE', 'TENT',
  'VISTA', 'CLIMB', 'SCREE', 'TALUS', 'ALPINE', 'MOSS', 'FERN', 'LAKE', 'RIVER', 'SPRING',
  'FALLS', 'GORGE', 'BLUFF', 'MESA', 'PEAK', 'HIKER', 'PACK', 'WATER', 'SUNRISE', 'DUSK',
  'MARMOT', 'BEAR', 'HAWK', 'EAGLE', 'TREK', 'RANGER', 'SNOW', 'GEAR', 'SHELTER', 'BRIDGE',
  'OUTLOOK', 'TUNDRA', 'WILD', 'PATH', 'GRANITE', 'SWITCH', 'BASALT', 'SANDSTONE', 'LIMESTONE', 'QUARTZ',
  'CANTEEN', 'KINDLING', 'EMBER', 'SMORES', 'HAMMOCK', 'TARP', 'STOVE', 'FILTER', 'POLES', 'GAITERS',
  'CRAMPON', 'ICEAXE', 'ROPE', 'HARNESS', 'CARABINER', 'HELMET', 'HEADLAMP', 'BEANIE', 'FLEECE', 'PONCHO',
  'BLISTER', 'SOCKS', 'TRAILMIX', 'GRANOLA', 'JERKY', 'APPLE', 'THERMOS', 'COCOA', 'BIVY', 'QUILT',
  'PILLOW', 'SLEEPING', 'CAMPSITE', 'PERMIT', 'FERRY', 'PORTAGE', 'CANOE', 'KAYAK', 'PADDLE', 'RAPIDS',
  'EDDY', 'DELTA', 'MARSH', 'BOG', 'POND', 'TARN', 'FJORD', 'ISLAND', 'COVE', 'DUNE',
  'PRAIRIE', 'STEPPE', 'BADLANDS', 'BUTTE', 'ARCH', 'HOODOO', 'SPIRE', 'PINNACLE', 'CRAG', 'LEDGE',
  'CHIMNEY', 'COL', 'NOTCH', 'GAP', 'PASS', 'SLOPE', 'BENCH', 'TERRACE', 'PLATEAU', 'VALLEY',
  'HOLLOW', 'GLEN', 'DELL', 'GROVE', 'THICKET', 'CANOPY', 'UNDERGROWTH', 'SAPLING', 'STUMP', 'BRANCH',
  'ACORN', 'PINECONE', 'BIRCH', 'MAPLE', 'SPRUCE', 'FIR', 'HEMLOCK', 'REDWOOD', 'SEQUOIA', 'JUNIPER',
  'SAGE', 'CACTUS', 'YUCCA', 'LICHEN', 'MUSHROOM', 'BERRY', 'HUCKLE', 'THISTLE', 'CLOVER', 'LUPINE',
  'POPPY', 'DAISY', 'WILLOW', 'ALDER', 'OAK', 'ELM', 'IVY', 'BRAMBLE', 'MOOSE', 'BISON',
  'DEER', 'FAWN', 'FOX', 'WOLF', 'COYOTE', 'LYNX', 'COUGAR', 'BOBCAT', 'BADGER', 'BEAVER',
  'OTTER', 'MINK', 'PIKA', 'CHIPMUNK', 'SQUIRREL', 'RAVEN', 'OWL', 'FALCON', 'OSPREY', 'HERON',
  'LOON', 'GROUSE', 'WREN', 'FINCH', 'JAY', 'SALMON', 'TROUT', 'FROG', 'NEWT', 'LIZARD',
  'SNAKE', 'BUTTERFLY', 'BEETLE', 'FIREFLY', 'CRICKET', 'DRAGONFLY', 'SUNSET', 'TWILIGHT', 'DAWN', 'MOONRISE',
  'STARS', 'COMET', 'GALAXY', 'AURORA', 'RAINBOW', 'THUNDER', 'LIGHTNING', 'DRIZZLE', 'FOG', 'MIST',
  'BREEZE', 'GUST', 'FROST', 'HAIL', 'SLEET', 'BLIZZARD', 'POWDER', 'CORNICE', 'AVALANCHE', 'MORAINE',
  'CREVASSE', 'SNOWFIELD', 'ICEFALL', 'GLISSADE', 'SCRAMBLE', 'BOULDERING', 'SUMMITED', 'ASCENT', 'DESCENT', 'TRAVERSE',
  'LOOP', 'SPUR', 'FORK', 'JUNCTION', 'MARKER', 'SIGNPOST', 'BOARDWALK', 'STEPS', 'LADDER', 'CABLE',
  'HUT', 'CABIN', 'LODGE', 'LOOKOUT', 'TOWER', 'BEACON', 'ROUTE', 'BEARING', 'CONTOUR', 'ELEVATION',
  'ALTITUDE', 'GRADIENT', 'MILEAGE', 'PACE', 'STRIDE', 'RHYTHM', 'BREATH', 'STAMINA', 'GRIT', 'WANDER',
  'EXPLORE', 'ROAM', 'RAMBLE', 'JOURNEY', 'VOYAGE', 'NOMAD', 'SCOUT', 'GUIDE', 'BUDDY', 'CREW',
];
export const WORDS: readonly string[] = RAW_WORDS.filter((w, i, all) => {
  if (w.length < 4 || w.length > SIZE || !/^[A-Z]+$/.test(w)) return false;
  // A palindrome (KAYAK) reads the same both ways, so it would count twice.
  if ([...w].reverse().join('') === w) return false;
  // First copy wins; a later word that contains, or sits inside, an earlier one goes.
  return all.slice(0, i).every((v) => v.length < 4 || v.length > SIZE || (!v.includes(w) && !w.includes(v)));
});

/** Days since 2026-01-01 for a `YYYY-MM-DD` key. */
function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor((Date.UTC(y!, (m ?? 1) - 1, d ?? 1) - Date.UTC(2026, 0, 1)) / 86_400_000);
}

/**
 * The day's eight words. The list is shuffled once per cycle and dealt eight
 * a day, so no word comes back until every word has had its day.
 */
export function wordsFor(date: string): string[] {
  const perCycle = Math.floor(WORDS.length / WORD_COUNT);
  const day = dayNumber(date);
  const cycle = Math.floor(day / perCycle);
  const slot = ((day % perCycle) + perCycle) % perCycle;
  const deck = [...WORDS];
  const rng = rngFor(String(cycle), 'trailwords-deck');
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck.slice(slot * WORD_COUNT, slot * WORD_COUNT + WORD_COUNT);
}

export type Cell = readonly [row: number, col: number];

export interface Placed {
  word: string;
  cells: Cell[];
}

export interface Puzzle {
  date: string;
  grid: string[][];
  words: Placed[];
}

/** Across, down, the two diagonals, and each backwards. */
const DIRS: readonly Cell[] = [
  [0, 1], [1, 0], [1, 1], [-1, 1],
  [0, -1], [-1, 0], [-1, -1], [1, -1],
];

const ALPHABET = 'ABCDEFGHIJKLMNOPRSTUVWY';

function pick<T>(list: readonly T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)]!;
}

export function buildPuzzle(date: string): Puzzle {
  // Rarely, two planted words overlap into a second copy of a third. Then deal again.
  let last: Puzzle | null = null;
  for (let deal = 0; deal < 20; deal++) {
    last = deal_(date, rngFor(date, deal === 0 ? 'trailwords' : `trailwords:${deal}`));
    if (last.words.length === WORD_COUNT && last.words.every((w) => occurrences(last!.grid, w.word) === 1)) return last;
  }
  return last!;
}

function deal_(date: string, rng: () => number): Puzzle {
  const grid: (string | null)[][] = Array.from({ length: SIZE }, () => Array<string | null>(SIZE).fill(null));
  const chosen = wordsFor(date);
  chosen.sort((a, b) => b.length - a.length);

  const words: Placed[] = [];
  for (const word of chosen) {
    for (let attempt = 0; attempt < 200; attempt++) {
      // Two in three go forwards, so the first find comes quickly.
      const dir = rng() < 0.66 ? pick(DIRS.slice(0, 4), rng) : pick(DIRS.slice(4), rng);
      const r0 = Math.floor(rng() * SIZE);
      const c0 = Math.floor(rng() * SIZE);
      const cells: Cell[] = [];
      let fits = true;
      for (let k = 0; k < word.length; k++) {
        const r = r0 + dir[0] * k;
        const c = c0 + dir[1] * k;
        if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) {
          fits = false;
          break;
        }
        const here = grid[r]![c];
        if (here != null && here !== word[k]) {
          fits = false;
          break;
        }
        cells.push([r, c]);
      }
      if (!fits) continue;
      cells.forEach(([r, c], k) => (grid[r]![c] = word[k]!));
      words.push({ word, cells });
      break;
    }
  }
  // Random fill can spell a target a second time, and the drag would only count one copy. Refill until each appears once.
  for (let tries = 0; ; tries++) {
    const filled = grid.map((row) => row.map((ch) => ch ?? pick(ALPHABET.split(''), rng)));
    if (tries >= 20 || words.every((w) => occurrences(filled, w.word) === 1)) return { date, grid: filled, words };
  }
}

/** How many times `word` reads in the grid, in any of the eight directions. */
export function occurrences(grid: readonly (readonly string[])[], word: string): number {
  let count = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      for (const [dr, dc] of DIRS) {
        let k = 0;
        while (k < word.length) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE || grid[rr]![cc] !== word[k]) break;
          k++;
        }
        if (k === word.length) count++;
      }
    }
  }
  return count;
}

/** The cells on a straight line from `a` to `b` (across, down or 45°), or null. */
export function lineCells(a: Cell, b: Cell): Cell[] | null {
  const dr = b[0] - a[0];
  const dc = b[1] - a[1];
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  const sr = Math.sign(dr);
  const sc = Math.sign(dc);
  return Array.from({ length: steps + 1 }, (_, k) => [a[0] + sr * k, a[1] + sc * k] as const);
}

const key = (cells: readonly Cell[]) => cells.map(([r, c]) => `${r},${c}`).join('|');

/** The hidden word a drag from `a` to `b` covers, either way round, or null. */
export function wordAt(puzzle: Puzzle, a: Cell, b: Cell): string | null {
  const cells = lineCells(a, b);
  if (!cells || cells.length < 2) return null;
  const forward = key(cells);
  const backward = key([...cells].reverse());
  return puzzle.words.find((w) => {
    const k = key(w.cells);
    return k === forward || k === backward;
  })?.word ?? null;
}

/** "1:07" from seconds. */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
