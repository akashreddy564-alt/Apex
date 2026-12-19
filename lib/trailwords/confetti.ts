/**
 * The confetti burst after a Switchback solve: thrown up from the bottom of
 * the screen, slowed by the air, then drifting back down. Distances are
 * fractions of the screen. Pure, for node tests; `confettiAt` runs per frame
 * on the UI thread.
 */

export const CONFETTI_COUNT = 96;
/** Seconds until every piece has fallen away. */
export const CONFETTI_SECONDS = 3.2;
const FADE_SECONDS = 0.5;

export interface ConfettiPiece {
  /** Where it launches from, across the screen. */
  x: number;
  /** How far it's thrown sideways, as a fraction of the width. */
  throwX: number;
  /** How high it's thrown, as a fraction of the height. */
  throwY: number;
  /** Launch delay in seconds. */
  delay: number;
  sway: number;
  phase: number;
  /** Turns per second, signed. */
  spin: number;
  size: number;
  round: boolean;
  /** Index into the colors, wrapped by the caller. */
  color: number;
}

/** Three bursts: both bottom corners aimed inward, and the middle aimed up. */
export function confettiPieces(rand: () => number, count = CONFETTI_COUNT): ConfettiPiece[] {
  const between = (low: number, high: number) => low + (high - low) * rand();
  return Array.from({ length: count }, (_, i) => {
    const burst = i % 3;
    return {
      x: burst === 0 ? 0 : burst === 1 ? 0.5 : 1,
      throwX: burst === 0 ? between(0.05, 0.75) : burst === 1 ? between(-0.45, 0.45) : between(-0.75, -0.05),
      throwY: between(0.55, 1.1),
      delay: burst === 1 ? between(0, 0.08) : between(0.1, 0.22),
      sway: between(0.01, 0.035),
      phase: between(0, Math.PI * 2),
      spin: between(0.5, 1.6) * (rand() < 0.5 ? -1 : 1),
      size: between(7, 12),
      round: rand() < 0.25,
      color: i,
    };
  });
}

/** Where a piece is `seconds` into the burst. `y` is the height above the bottom edge. */
export function confettiAt(piece: ConfettiPiece, seconds: number): { x: number; y: number; opacity: number; turn: number } {
  'worklet';
  const t = seconds - piece.delay;
  if (t <= 0) return { x: piece.x, y: -0.05, opacity: 0, turn: 0 };
  const left = CONFETTI_SECONDS - seconds;
  return {
    x: piece.x + piece.throwX * (1 - Math.exp(-2.6 * t)) + piece.sway * Math.sin(piece.phase + t * 4),
    y: piece.throwY * (1 - Math.exp(-3.4 * t)) - 0.14 * t * t,
    opacity: Math.max(0, Math.min(1, left / FADE_SECONDS)),
    turn: piece.spin * t,
  };
}
