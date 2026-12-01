import {
  answer,
  expectedComparisons,
  startSession,
  type PlacementAnswer,
  type PlacementSession,
} from './ranking.ts';

export type InsertRejectReason = 'duplicate' | 'empty' | 'out-of-range';

export interface Inserted {
  ok: true;
  order: string[];
  index: number;
  comparisons: number;
  choices: PlacementAnswer[];
}

export interface InsertRejected {
  ok: false;
  reason: InsertRejectReason;
  order: string[];
}

/**
 * Answers that binary-insert at `index` (0 through `length`).
 * An empty order needs no answers. The sequence matches `answer`: "new" is
 * better than the probe, "opponent" is worse.
 */
export function choicesForInsert(length: number, index: number): PlacementAnswer[] {
  const choices: PlacementAnswer[] = [];
  let low = 0;
  let high = length - 1;
  while (low <= high) {
    const probe = (low + high) >> 1;
    if (index <= probe) {
      choices.push('new');
      high = probe - 1;
    } else {
      choices.push('opponent');
      low = probe + 1;
    }
  }
  return choices;
}

function replay(order: readonly string[], choices: readonly PlacementAnswer[]): PlacementSession {
  let session = startSession([...order]);
  for (const choice of choices) {
    session = answer(session, choice);
    if (session.done != null) break;
  }
  return session;
}

/** Insert `id` at `index` in a best-first order. Neighbors are not renumbered. */
export function insertInto(order: readonly string[], id: string, index: number): Inserted | InsertRejected {
  if (!id) return { ok: false, reason: 'empty', order: [...order] };
  if (order.includes(id)) return { ok: false, reason: 'duplicate', order: [...order] };
  if (index < 0 || index > order.length) return { ok: false, reason: 'out-of-range', order: [...order] };

  const choices = choicesForInsert(order.length, index);
  const session = replay(order, choices);
  if (session.done !== index) {
    throw new Error(`Insert at ${index} landed on ${String(session.done)}`);
  }
  const next = [...order];
  next.splice(index, 0, id);
  return { ok: true, order: next, index, comparisons: choices.length, choices };
}

export interface BatchPlacement {
  id: string;
  /** Index in the order as it stands after earlier accepted inserts. */
  index: number;
}

export interface BatchInsertResult {
  order: string[];
  placed: { id: string; index: number; comparisons: number }[];
  rejected: { id: string; reason: InsertRejectReason }[];
}

/**
 * Binary-insert several hikes, each against the order left by the one before.
 * A duplicate id is refused and does not move the others.
 */
export function insertBatch(order: readonly string[], placements: readonly BatchPlacement[]): BatchInsertResult {
  let current = [...order];
  const placed: BatchInsertResult['placed'] = [];
  const rejected: BatchInsertResult['rejected'] = [];
  for (const placement of placements) {
    const result = insertInto(current, placement.id, placement.index);
    if (!result.ok) {
      rejected.push({ id: placement.id, reason: result.reason });
      continue;
    }
    current = result.order;
    placed.push({ id: placement.id, index: result.index, comparisons: result.comparisons });
  }
  return { order: current, placed, rejected };
}

/**
 * Worst-case comparisons still left in this window.
 * Skipped opponents are not counted. A finished session has none left.
 */
export function remainingComparisons(session: PlacementSession): number {
  if (session.done != null) return 0;
  const skipped = new Set(session.skipped);
  let count = 0;
  for (let i = session.low; i <= session.high; i++) {
    const id = session.order[i];
    if (id && !skipped.has(id)) count += 1;
  }
  return expectedComparisons(count);
}
