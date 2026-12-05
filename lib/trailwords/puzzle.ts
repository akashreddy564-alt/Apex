/**
 * Trail Words: a daily word search. Eight outdoor words hidden in a 9×9 grid,
 * across, down or diagonal, some backwards. Same date, same puzzle for
 * everyone. Pure, so node tests can run it.
 */
import { rngFor } from '../daily/random.ts';

export const SIZE = 9;
export const WORD_COUNT = 8;

/** 4–8 letters so every one fits the grid with room to cross. */
export const WORDS = [
  'SUMMIT', 'RIDGE', 'TRAIL', 'CAIRN', 'BLAZE', 'SADDLE', 'SWITCHBACK', 'CANYON', 'MEADOW', 'GLACIER',
  'BOULDER', 'CREEK', 'FOREST', 'PINE', 'CEDAR', 'ASPEN', 'BOOTS', 'COMPASS', 'LANTERN', 'CAMPFIRE',
  'TENT', 'VISTA', 'CLIMB', 'SCREE', 'TALUS', 'ALPINE', 'MOSS', 'FERN', 'LAKE', 'RIVER',
  'SPRING', 'FALLS', 'GORGE', 'BLUFF', 'MESA', 'PEAK', 'TRAILHEAD', 'HIKER', 'PACK', 'WATER',
  'SUNRISE', 'DUSK', 'MARMOT', 'ELK', 'BEAR', 'HAWK', 'EAGLE', 'TREK', 'RANGER', 'SNOW',
  'MAP', 'GEAR', 'SHELTER', 'BRIDGE', 'SUMMITS', 'OUTLOOK', 'TUNDRA', 'WILD', 'PATH', 'GRANITE',
].filter((w) => w.length >= 4 && w.length <= SIZE);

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
  const pool = [...new Set(WORDS)];
  // Shuffle, then place the longest first: they're the hardest to fit.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const chosen: string[] = [];
  for (const w of pool) {
    if (chosen.length === WORD_COUNT) break;
    // No word inside another (SUMMIT in SUMMITS), or finding one finds both.
    if (chosen.some((c) => c.includes(w) || w.includes(c))) continue;
    chosen.push(w);
  }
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
