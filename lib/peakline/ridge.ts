/**
 * Layout for Peak Line's bars. The heights stay hidden in the puzzle; this
 * only turns a sketch into columns that read as one ridge.
 */

export const SKY_TOP = '#1A2226';
export const SKY_BOTTOM = '#101412';
export const MIST_FAR = '#2A3834';
export const MIST_NEAR = '#1C2824';
export const ROCK = '#3E4641';
export const ROCK_SHADE = '#2A312E';
export const ROCK_CAP = '#5C645E';
export const GROUND = '#0C0E0D';
export const SNOW = '#F4F1EA';

/** Gap between one bar's result and the next, so each cue can be its own beat. */
export const RESULT_BEAT_MS = 70;

export interface ColumnFrame {
  index: number;
  x: number;
  width: number;
  /** Rock height in pixels, from the baseline up to the tip. */
  rock: number;
  /** Baseline, measured from the top of the scene. */
  base: number;
  /** Tip, measured from the top of the scene. */
  tip: number;
}

export interface SceneMetrics {
  top: number;
  base: number;
  plot: number;
  ground: number;
  frames: ColumnFrame[];
}

export function sceneMetrics(values: readonly number[], width: number, height: number, maxElev: number): SceneMetrics {
  const ground = height < 140 ? 6 : 12;
  const top = height < 140 ? 12 : 34;
  const base = height - ground;
  const plot = Math.max(1, base - top);
  const padX = width < 180 ? 8 : 14;
  const gap = width < 180 ? 2 : 4;
  const count = Math.max(1, values.length);
  const inner = Math.max(1, width - padX * 2);
  const col = (inner - gap * Math.max(0, count - 1)) / count;
  const frames = values.map((value, index) => {
    const rock = (Math.max(0, value) / maxElev) * plot;
    const x = padX + index * (col + gap);
    return { index, x, width: col, rock, base, tip: base - rock };
  });
  return { top, base, plot, ground, frames };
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

/** The crest alone, stroked once the face has filled in. */
export function crestPath(frames: readonly ColumnFrame[]): string {
  return frames
    .map((frame, index) => {
      const x = frame.x + frame.width / 2;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${frame.tip.toFixed(1)}`;
    })
    .join(' ');
}

/** The massif that fills in once every bar is right. Tips, then the baseline. */
export function summitPath(frames: readonly ColumnFrame[]): string {
  if (frames.length === 0) return '';
  const first = frames[0]!;
  const last = frames[frames.length - 1]!;
  const line = frames
    .map((frame, index) => {
      const x = frame.x + frame.width / 2;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${frame.tip.toFixed(1)}`;
    })
    .join(' ');
  return `${line} L${(last.x + last.width).toFixed(1)} ${last.base.toFixed(1)} L${first.x.toFixed(1)} ${first.base.toFixed(1)} Z`;
}

/** A far range. Fixed shape, so it never spells today's line. */
export function mistPath(width: number, height: number, lift: number): string {
  const base = height - 2;
  const rise = width < 180 ? 16 : 28;
  const y = (fraction: number) => base - lift - fraction * rise;
  return `M0 ${base} L0 ${y(0.35).toFixed(1)} Q${(width * 0.2).toFixed(1)} ${y(0.9).toFixed(1)} ${(width * 0.38).toFixed(1)} ${y(0.42).toFixed(1)} T${(width * 0.7).toFixed(1)} ${y(0.72).toFixed(1)} T${width.toFixed(1)} ${y(0.3).toFixed(1)} L${width.toFixed(1)} ${base} Z`;
}
