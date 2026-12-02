/**
 * Layout for Peak Line's bars. Every edge is an integer on one grid:
 * equal column widths, one gap, one baseline. No curves.
 */

export const SKY = '#101412';
export const RANGE = '#1A2420';
export const ROCK = '#3A423E';
export const ROCK_SHADE = '#2C3330';
export const ROCK_CAP = '#4A524C';
export const GROUND = '#0C0E0D';
export const BONE = '#F4F1EA';

/** Even gap between one bar's result and the next. */
export const RESULT_BEAT_MS = 80;
/** Shared duration for a height move, an arrow, a lock, and the summit sweep. */
export const MOTION_MS = 280;

export interface ColumnFrame {
  index: number;
  x: number;
  width: number;
  /** Column height in pixels, cap included, from the baseline to the tip. */
  rock: number;
  /** Cap of the facet, the same for every column in the scene. */
  cap: number;
  /** Baseline, from the top of the scene. */
  base: number;
  /** Tip, from the top of the scene. */
  tip: number;
}

export interface SceneMetrics {
  width: number;
  height: number;
  top: number;
  base: number;
  plot: number;
  ground: number;
  gap: number;
  frames: ColumnFrame[];
}

export function capHeight(columnWidth: number): number {
  return columnWidth < 24 ? 6 : 12;
}

function frameOf(width: number, height: number) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const ground = h < 140 ? 8 : 12;
  const top = h < 140 ? 18 : 40;
  const base = h - ground;
  const plot = Math.max(1, base - top);
  return { width: w, height: h, ground, top, base, plot };
}

export function sceneMetrics(values: readonly number[], width: number, height: number, maxElev: number): SceneMetrics {
  const scene = frameOf(width, height);
  const gap = scene.width < 180 ? 2 : 4;
  const count = Math.max(1, values.length);
  const margin = scene.width < 180 ? 8 : 16;
  let col = Math.floor((scene.width - margin * 2 - gap * (count - 1)) / count);
  if (col % 2 === 1) col -= 1;
  col = Math.max(2, col);
  const used = col * count + gap * (count - 1);
  const padX = Math.floor((scene.width - used) / 2);
  const cap = capHeight(col);
  const frames = values.map((value, index) => {
    const rock = Math.max(cap + 4, Math.round((Math.max(0, value) / maxElev) * scene.plot));
    const x = padX + index * (col + gap);
    return { index, x, width: col, rock, cap, base: scene.base, tip: scene.base - rock };
  });
  return { ...scene, gap, frames };
}

/** The one bar that stands above the others, or null when the sketch is flat. */
export function uniquePeak(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let peak = 0;
  let unique = true;
  for (let index = 1; index < values.length; index++) {
    const height = values[index]!;
    if (height > values[peak]!) {
      peak = index;
      unique = true;
    } else if (height === values[peak]) unique = false;
  }
  return unique ? peak : null;
}

/**
 * The face under the columns. Each cap is traced exactly (shoulder, apex,
 * shoulder) so the fill covers the bars and does not leave a step beside them.
 */
export function summitPath(frames: readonly ColumnFrame[]): string {
  if (frames.length === 0) return '';
  const first = frames[0]!;
  const last = frames[frames.length - 1]!;
  const crest = [`M${first.x} ${first.base}`];
  for (const frame of frames) {
    const apex = frame.x + frame.width / 2;
    const shoulder = frame.tip + frame.cap;
    crest.push(`L${frame.x} ${shoulder}`, `L${apex} ${frame.tip}`, `L${frame.x + frame.width} ${shoulder}`);
  }
  crest.push(`L${last.x + last.width} ${last.base}`, 'Z');
  return crest.join(' ');
}

/** Isosceles cap. `width` is even, so the apex sits on a pixel. */
export function peakPath(width: number, cap: number): string {
  return `M0 ${cap} L${width / 2} 0 L${width} ${cap} Z`;
}

/** A fixed horizon of straight peaks. It is not today's line. */
export function rangePath(width: number, height: number): string {
  const scene = frameOf(width, height);
  const lift = scene.width < 180 ? [12, 20, 14, 18] : [22, 36, 24, 30];
  const xs = [0, 0.16, 0.38, 0.6, 0.82, 1].map((fraction) => Math.round(fraction * scene.width));
  const ys = [scene.base, scene.base - lift[0]!, scene.base - lift[1]!, scene.base - lift[2]!, scene.base - lift[3]!, scene.base];
  const line = xs.map((x, index) => `${index === 0 ? 'M' : 'L'}${x} ${ys[index]}`).join(' ');
  return `${line} Z`;
}
