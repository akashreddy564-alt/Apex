export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A touch that ended near where it began, quickly: a tap, not a scroll or a drag. */
export function isTap(start: { x: number; y: number; t: number }, end: { x: number; y: number; t: number }): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) < 10 && end.t - start.t < 600;
}

/**
 * Close the keyboard after a tap unless the tap was in the field being typed
 * in, or it moved typing to another field.
 */
export function shouldDismiss({
  focusedAtStart,
  focusedNow,
  rect,
  point,
}: {
  focusedAtStart: unknown;
  focusedNow: unknown;
  rect: Rect | null;
  point: { x: number; y: number };
}): boolean {
  if (!focusedAtStart || focusedNow !== focusedAtStart) return false;
  if (rect && point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height) {
    return false;
  }
  return true;
}
