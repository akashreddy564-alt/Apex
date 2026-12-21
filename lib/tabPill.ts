/**
 * Geometry for the tab bar's sliding pill. Pure and worklet-safe, so the
 * drag can run it on the UI thread every frame and tests can run it in Node.
 */

/** Gap between the pill and the edges of its tab slot. */
export const PILL_INSET = 6;

export type Row = {
  /** Width of the whole bar. */
  width: number;
  /** Horizontal padding the bar puts on each side of its tab row. */
  pad: number;
  /** Number of tabs. */
  count: number;
};

/** Width of one tab slot. */
export function slotWidth(row: Row): number {
  'worklet';
  return row.count > 0 ? Math.max(0, row.width - row.pad * 2) / row.count : 0;
}

/** The pill's left and right edges when it rests on tab `index`. */
export function pillEdges(row: Row, index: number): { left: number; right: number } {
  'worklet';
  const w = slotWidth(row);
  const left = row.pad + index * w + PILL_INSET;
  return { left, right: left + Math.max(0, w - PILL_INSET * 2) };
}

/** The pill's centre on tab `index`. */
export function slotCenter(row: Row, index: number): number {
  'worklet';
  return row.pad + (index + 0.5) * slotWidth(row);
}

/** The tab whose slot holds `x`, clamped to the row. */
export function slotAt(row: Row, x: number): number {
  'worklet';
  const w = slotWidth(row);
  if (w <= 0) return 0;
  return Math.min(row.count - 1, Math.max(0, Math.floor((x - row.pad) / w)));
}

/**
 * Where a released drag lands: the centre carried a little further by the
 * fling (`velocity` in px/s), so a flick toward a tab picks it even if the
 * finger stopped short.
 */
export function landingSlot(row: Row, center: number, velocity: number): number {
  'worklet';
  return slotAt(row, center + velocity * 0.12);
}

/**
 * Rubber-band a centre past the first or last tab: free inside, then each
 * extra pixel moves it less, never more than `limit` past the end.
 */
export function rubberBand(center: number, min: number, max: number, limit: number): number {
  'worklet';
  if (center >= min && center <= max) return center;
  const over = center < min ? min - center : center - max;
  const eased = limit * (1 - 1 / ((over * 0.55) / Math.max(1, limit) + 1));
  return center < min ? min - eased : max + eased;
}
