export type ResolvedAppearance = 'dark' | 'light';
export type Appearance = ResolvedAppearance | 'system';
export type ScoreStyle = 'number' | 'peak' | 'blaze';

export interface Settings {
  appearance: Appearance;
  scoreStyle: ScoreStyle;
  /** Live map, distance left and off-trail warnings while recording. Off unless the hiker turns it on, until it has been walked for real. */
  trailGuide: boolean;
}

const APPEARANCES: readonly Appearance[] = ['system', 'dark', 'light'];
const SCORE_STYLES: readonly ScoreStyle[] = ['number', 'peak', 'blaze'];

/** Stored settings from any older or broken build, with each bad field reset to its default. */
export function parseSettings(raw: unknown): Settings {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  // Apex is designed light-first; dark stays a choice in Settings.
  const appearance = APPEARANCES.find((v) => v === record.appearance) ?? 'light';
  const scoreStyle = SCORE_STYLES.find((v) => v === record.scoreStyle) ?? 'number';
  return { appearance, scoreStyle, trailGuide: record.trailGuide === true };
}

/** Resolves `'system'` against the OS color scheme (`'dark'` or `'light'`). */
export function resolveAppearance(
  appearance: Appearance,
  systemScheme: 'dark' | 'light' | 'unspecified' | null | undefined,
): ResolvedAppearance {
  if (appearance === 'system') return systemScheme === 'dark' ? 'dark' : 'light';
  return appearance;
}

/**
 * Tell native pickers, keyboards and alerts which scheme to use.
 * Passing `'unspecified'` for `'system'` lets the OS scheme take over.
 * React Native Web has no `setColorScheme`, so this skips it there.
 */
export function applyNativeScheme(
  appearance: Appearance,
  api: { setColorScheme?: (scheme: 'dark' | 'light' | 'unspecified') => void },
): void {
  if (typeof api.setColorScheme === 'function') {
    api.setColorScheme(appearance === 'system' ? 'unspecified' : appearance);
  }
}
