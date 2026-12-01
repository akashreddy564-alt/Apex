/**
 * Ridge, the daily route. One board per local date: cliffs, numbered cairns,
 * and a path that visits every open cell once and the cairns in order.
 * Generation is a pure function of the date, so every phone builds the same
 * puzzle with no network. The solver does not read `solution`.
 */

import { puzzleNumber, weekdayIndex } from './date.ts';

export interface Cell {
  r: number;
  c: number;
}

export interface RidgeSpec {
  rows: number;
  cols: number;
  blocked: number;
  cairns: number;
  /** Short difficulty name for the weekday. */
  name: string;
}

export interface RidgePuzzle {
  date: string;
  number: number;
  rows: number;
  cols: number;
  name: string;
  blocked: Cell[];
  /** Cairn 1 is index 0. */
  cairns: Cell[];
  /** Open cells, which is also the solution length. */
  open: number;
  parSeconds: number;
  /**
   * One complete route. Proof that the board is solvable, and the fallback
   * the tests replay. The board never receives it.
   */
  solution: Cell[];
}

/** Sunday = 0. Monday is the warm-up; Sunday adds cairns, not a new rule. */
const SPECS: readonly RidgeSpec[] = [
  { rows: 6, cols: 6, blocked: 4, cairns: 8, name: 'Summit' },
  { rows: 5, cols: 5, blocked: 0, cairns: 4, name: 'Approach' },
  { rows: 5, cols: 5, blocked: 2, cairns: 5, name: 'Spur' },
  { rows: 5, cols: 6, blocked: 3, cairns: 5, name: 'Traverse' },
  { rows: 6, cols: 6, blocked: 4, cairns: 6, name: 'Switchback' },
  { rows: 6, cols: 6, blocked: 5, cairns: 6, name: 'Ridge' },
  { rows: 6, cols: 6, blocked: 6, cairns: 7, name: 'Arete' },
];

const DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const GROW_ATTEMPTS = 40;
const GROW_NODE_CAP = 8_000;
const SOLVE_NODE_CAP = 80_000;

export function specFor(date: string): RidgeSpec {
  return SPECS[weekdayIndex(date)] ?? SPECS[1]!;
}

/** A clean line is about this long. Used only to grade the share card. */
export function parSeconds(open: number, cairns: number): number {
  return Math.round(10 + open * 0.9 + cairns * 2);
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.r === b.r && a.c === b.c;
}

export function orthogonal(a: Cell, b: Cell): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
}

function inBounds(cell: Cell, rows: number, cols: number): boolean {
  return cell.r >= 0 && cell.c >= 0 && cell.r < rows && cell.c < cols;
}

function keyOf(cell: Cell, cols: number): number {
  return cell.r * cols + cell.c;
}

function cellOf(id: number, cols: number): Cell {
  return { r: Math.floor(id / cols), c: id % cols };
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashDate(date: string): number {
  let hash = 2166136261;
  for (let i = 0; i < date.length; i++) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function shuffle(items: number[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = items[i]!;
    items[i] = items[j]!;
    items[j] = swap;
  }
}

/** Serpentine across the rectangle. Always a Hamiltonian path. */
function serpentine(rows: number, cols: number): Cell[] {
  const path: Cell[] = [];
  for (let r = 0; r < rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < cols; c++) path.push({ r, c });
    } else {
      for (let c = cols - 1; c >= 0; c--) path.push({ r, c });
    }
  }
  return path;
}

/**
 * Open cells are one connected component, and none of them is walled in
 * unless it is the only cell. A zero-degree cell fails the flood.
 */
function openIsPlayable(blocked: Uint8Array, rows: number, cols: number): boolean {
  const total = rows * cols;
  let start = -1;
  let open = 0;
  for (let i = 0; i < total; i++) {
    if (blocked[i]) continue;
    open++;
    start = i;
  }
  if (open === 0 || start < 0) return false;
  const seen = new Uint8Array(total);
  const stack = [start];
  seen[start] = 1;
  let count = 0;
  while (stack.length > 0) {
    const id = stack.pop()!;
    count++;
    const r = Math.floor(id / cols);
    const c = id - r * cols;
    for (const [dr, dc] of DIRS) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
      const next = rr * cols + cc;
      if (blocked[next] || seen[next]) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }
  return count === open;
}

/**
 * After stepping on `head`, every still-open cell has to be reachable from
 * the head. Otherwise the route has already cut itself off.
 */
function remainderHolds(
  visited: Uint8Array,
  blocked: Uint8Array,
  rows: number,
  cols: number,
  headR: number,
  headC: number,
): boolean {
  const total = rows * cols;
  let start = -1;
  let left = 0;
  for (let i = 0; i < total; i++) {
    if (blocked[i] || visited[i]) continue;
    left++;
    start = i;
  }
  if (left === 0) return true;
  const seen = new Uint8Array(total);
  const stack = [start];
  seen[start] = 1;
  let count = 0;
  let touches = false;
  while (stack.length > 0) {
    const id = stack.pop()!;
    count++;
    const r = Math.floor(id / cols);
    const c = id - r * cols;
    for (const [dr, dc] of DIRS) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
      if (rr === headR && cc === headC) touches = true;
      const next = rr * cols + cc;
      if (blocked[next] || visited[next] || seen[next]) continue;
      seen[next] = 1;
      stack.push(next);
    }
  }
  return count === left && touches;
}

function neighborIds(id: number, rows: number, cols: number, blocked: Uint8Array, visited: Uint8Array): number[] {
  const r = Math.floor(id / cols);
  const c = id - r * cols;
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const rr = r + dr;
    const cc = c + dc;
    if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
    const next = rr * cols + cc;
    if (blocked[next] || visited[next]) continue;
    out.push(next);
  }
  return out;
}

/**
 * Grow a path through every open cell. Warnsdorff (fewest exits first) plus
 * the connectivity cut keeps a 6×6 from wandering. Returns null when the
 * node cap runs out.
 */
function growPath(
  rows: number,
  cols: number,
  blocked: Uint8Array,
  start: number,
  rng: () => number,
  nodeCap: number,
): Cell[] | null {
  const total = rows * cols;
  let open = 0;
  for (let i = 0; i < total; i++) if (!blocked[i]) open++;
  const visited = new Uint8Array(total);
  const path: number[] = [];
  let nodes = 0;

  const walk = (id: number): boolean => {
    if (nodes++ > nodeCap) return false;
    visited[id] = 1;
    path.push(id);
    if (path.length === open) return true;
    const options = neighborIds(id, rows, cols, blocked, visited);
    const ranked = options.map((next) => {
      visited[next] = 1;
      const exits = neighborIds(next, rows, cols, blocked, visited).length;
      visited[next] = 0;
      return { next, exits, tie: rng() };
    });
    ranked.sort((a, b) => a.exits - b.exits || a.tie - b.tie);
    for (const option of ranked) {
      visited[option.next] = 1;
      const cell = cellOf(option.next, cols);
      const ok = remainderHolds(visited, blocked, rows, cols, cell.r, cell.c);
      visited[option.next] = 0;
      if (!ok) continue;
      if (walk(option.next)) return true;
      if (nodes > nodeCap) {
        path.pop();
        visited[id] = 0;
        return false;
      }
    }
    path.pop();
    visited[id] = 0;
    return false;
  };

  if (!walk(start)) return null;
  return path.map((id) => cellOf(id, cols));
}

function edgeStarts(blocked: Uint8Array, rows: number, cols: number): number[] {
  const edges: number[] = [];
  const rest: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = r * cols + c;
      if (blocked[id]) continue;
      if (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) edges.push(id);
      else rest.push(id);
    }
  }
  return edges.length > 0 ? edges : rest;
}

interface Grown {
  path: Cell[];
  blocked: Cell[];
}

function grow(spec: RidgeSpec, rng: () => number): Grown {
  const total = spec.rows * spec.cols;
  const order = Array.from({ length: total }, (_, i) => i);
  for (let attempt = 0; attempt < GROW_ATTEMPTS; attempt++) {
    shuffle(order, rng);
    const blocked = new Uint8Array(total);
    for (let i = 0; i < spec.blocked; i++) blocked[order[i]!] = 1;
    if (!openIsPlayable(blocked, spec.rows, spec.cols)) continue;
    const starts = edgeStarts(blocked, spec.rows, spec.cols);
    shuffle(starts, rng);
    const tries = Math.min(4, starts.length);
    for (let s = 0; s < tries; s++) {
      const path = growPath(spec.rows, spec.cols, blocked, starts[s]!, rng, GROW_NODE_CAP);
      if (!path) continue;
      const cliffs: Cell[] = [];
      for (let i = 0; i < total; i++) if (blocked[i]) cliffs.push(cellOf(i, spec.cols));
      cliffs.sort((a, b) => a.r - b.r || a.c - b.c);
      return { path, blocked: cliffs };
    }
  }
  // Same counts, duller shape: clip the tail of a serpentine. Still a route.
  const full = serpentine(spec.rows, spec.cols);
  const path = full.slice(0, total - spec.blocked);
  const blocked = full.slice(total - spec.blocked).sort((a, b) => a.r - b.r || a.c - b.c);
  return { path, blocked };
}

/**
 * Cairn 1 is the trailhead and the last cairn is the end of the known route.
 * Interior cairns sit on the path with at least one cell between them, so a
 * cairn is never just "the next square" all the way up.
 */
function placeCairns(path: readonly Cell[], count: number, rng: () => number): Cell[] {
  // One free cell between cairns, plus the trailhead and the end.
  const room = Math.max(2, Math.floor((path.length + 1) / 2));
  const n = Math.min(count, room, path.length);
  const indices = [0];
  const interior = n - 2;
  for (let i = 1; i <= interior; i++) {
    const ideal = Math.round((i * (path.length - 1)) / (interior + 1));
    const jitter = Math.floor(rng() * 3) - 1;
    const prev = indices[indices.length - 1]!;
    const min = prev + 2;
    // Leave a gap of one cell for every cairn still to be placed, including the end.
    const max = path.length - 1 - 2 * (interior - i + 1);
    indices.push(Math.min(max, Math.max(min, ideal + jitter)));
  }
  if (n >= 2) indices.push(path.length - 1);
  return indices.map((index) => path[index]!);
}

export function buildRidge(date: string): RidgePuzzle {
  const spec = specFor(date);
  const rng = mulberry32(hashDate(date));
  const grown = grow(spec, rng);
  const cairns = placeCairns(grown.path, spec.cairns, rng);
  return {
    date,
    number: puzzleNumber(date),
    rows: spec.rows,
    cols: spec.cols,
    name: spec.name,
    blocked: grown.blocked,
    cairns,
    open: grown.path.length,
    parSeconds: parSeconds(grown.path.length, cairns.length),
    solution: grown.path,
  };
}

const cache = new Map<string, RidgePuzzle>();

/** Memoized `buildRidge`. The board for a date does not change during a session. */
export function ridgeFor(date: string): RidgePuzzle {
  const hit = cache.get(date);
  if (hit) return hit;
  const puzzle = buildRidge(date);
  cache.set(date, puzzle);
  return puzzle;
}

function blockedSet(puzzle: RidgePuzzle): Set<string> {
  return new Set(puzzle.blocked.map((cell) => `${cell.r},${cell.c}`));
}

function cairnIndex(puzzle: RidgePuzzle, cell: Cell): number {
  return puzzle.cairns.findIndex((cairn) => sameCell(cairn, cell));
}

/** How many cairns the path has already taken, which is the next index due. */
export function nextCairn(path: readonly Cell[], puzzle: RidgePuzzle): number {
  let next = 0;
  for (const cell of path) {
    if (cairnIndex(puzzle, cell) === next) next++;
  }
  return next;
}

export function canExtend(path: readonly Cell[], cell: Cell, puzzle: RidgePuzzle): boolean {
  if (!inBounds(cell, puzzle.rows, puzzle.cols)) return false;
  if (blockedSet(puzzle).has(`${cell.r},${cell.c}`)) return false;
  const cairn = cairnIndex(puzzle, cell);
  const due = nextCairn(path, puzzle);
  if (path.length === 0) return cairn === 0;
  const last = path[path.length - 1]!;
  if (!orthogonal(last, cell)) return false;
  if (path.some((step) => sameCell(step, cell))) return false;
  if (cairn >= 0 && cairn !== due) return false;
  return true;
}

export type StepEffect = 'extend' | 'undo' | 'reject' | 'ignore';

/**
 * One finger-move. Extending commits. Stepping back onto the previous cell
 * undoes. An adjacent cell that breaks cairn order rejects. Everything else
 * (a cliff, a diagonal, a cell you already left) is ignored.
 */
export function stepPath(
  path: readonly Cell[],
  cell: Cell,
  puzzle: RidgePuzzle,
): { path: Cell[]; effect: StepEffect } {
  if (path.length > 0) {
    const last = path[path.length - 1]!;
    if (sameCell(last, cell)) return { path: path as Cell[], effect: 'ignore' };
    if (path.length >= 2 && sameCell(path[path.length - 2]!, cell)) {
      return { path: path.slice(0, -1), effect: 'undo' };
    }
  }
  if (canExtend(path, cell, puzzle)) return { path: [...path, cell], effect: 'extend' };
  if (path.length > 0 && orthogonal(path[path.length - 1]!, cell) && inBounds(cell, puzzle.rows, puzzle.cols)) {
    const blocked = blockedSet(puzzle).has(`${cell.r},${cell.c}`);
    const revisited = path.some((step) => sameCell(step, cell));
    if (!blocked && !revisited) return { path: path as Cell[], effect: 'reject' };
  }
  return { path: path as Cell[], effect: 'ignore' };
}

export function isLegalPrefix(path: readonly Cell[], puzzle: RidgePuzzle): boolean {
  let walked: Cell[] = [];
  for (const cell of path) {
    if (!canExtend(walked, cell, puzzle)) return false;
    walked = [...walked, cell];
  }
  return true;
}

export function isSolved(path: readonly Cell[], puzzle: RidgePuzzle): boolean {
  return path.length === puzzle.open && path.length > 0 && isLegalPrefix(path, puzzle);
}

interface SolveFrame {
  id: number;
  /** Next option index to try. */
  cursor: number;
  options: number[];
}

/**
 * Finds some complete route from the cairns and cliffs alone. Used to prove
 * a board is solvable without trusting `solution`. Null when the cap hits.
 */
export function solveRidge(puzzle: RidgePuzzle, nodeCap = SOLVE_NODE_CAP): Cell[] | null {
  if (puzzle.cairns.length === 0) return null;
  const cols = puzzle.cols;
  const total = puzzle.rows * cols;
  const blocked = new Uint8Array(total);
  for (const cell of puzzle.blocked) {
    if (!inBounds(cell, puzzle.rows, cols)) return null;
    blocked[keyOf(cell, cols)] = 1;
  }
  const cairnAt = new Int16Array(total);
  cairnAt.fill(-1);
  puzzle.cairns.forEach((cell, index) => {
    if (!inBounds(cell, puzzle.rows, cols)) return;
    cairnAt[keyOf(cell, cols)] = index;
  });
  const start = puzzle.cairns[0]!;
  if (blocked[keyOf(start, cols)] || cairnAt[keyOf(start, cols)] !== 0) return null;

  let open = 0;
  for (let i = 0; i < total; i++) if (!blocked[i]) open++;

  const visited = new Uint8Array(total);
  const stack: SolveFrame[] = [];
  let nodes = 0;
  let due = 0;

  const optionsFor = (id: number): number[] => {
    const raw = neighborIds(id, puzzle.rows, cols, blocked, visited);
    const ranked = raw.map((next) => {
      visited[next] = 1;
      const exits = neighborIds(next, puzzle.rows, cols, blocked, visited).length;
      visited[next] = 0;
      const cairn = cairnAt[next]!;
      // A wrong cairn is a dead step. Rank it last so it is never the first try;
      // it is also filtered below.
      return { next, exits, cairn };
    });
    ranked.sort((a, b) => a.exits - b.exits || a.next - b.next);
    const kept: number[] = [];
    for (const option of ranked) {
      if (option.cairn >= 0 && option.cairn !== due) continue;
      visited[option.next] = 1;
      const cell = cellOf(option.next, cols);
      const ok = remainderHolds(visited, blocked, puzzle.rows, cols, cell.r, cell.c);
      visited[option.next] = 0;
      if (ok) kept.push(option.next);
    }
    return kept;
  };

  const startId = keyOf(start, cols);
  visited[startId] = 1;
  due = 1;
  stack.push({ id: startId, cursor: 0, options: optionsFor(startId) });

  while (stack.length > 0) {
    if (nodes++ > nodeCap) return null;
    if (stack.length === open) return stack.map((frame) => cellOf(frame.id, cols));
    const frame = stack[stack.length - 1]!;
    if (frame.cursor >= frame.options.length) {
      visited[frame.id] = 0;
      if (cairnAt[frame.id] === due - 1) due--;
      stack.pop();
      continue;
    }
    const next = frame.options[frame.cursor]!
    frame.cursor++;
    visited[next] = 1;
    if (cairnAt[next] === due) due++;
    stack.push({ id: next, cursor: 0, options: optionsFor(next) });
  }
  return null;
}
