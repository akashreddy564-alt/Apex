/** Rows of `daily_results_day()`: who shared a daily game result, best first. Pure, for node tests. */

export interface DayResult {
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  /** Summit: guesses used (7 = didn't get it). */
  guesses: number | null;
  /** Trail Words: seconds to find every word. */
  seconds: number | null;
  isMe: boolean;
}

export function mapDayResult(row: Record<string, unknown>): DayResult | null {
  if (typeof row.user_id !== 'string' || typeof row.username !== 'string') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const guesses = n(row.guesses);
  const seconds = n(row.seconds);
  if (guesses == null && seconds == null) return null;
  return {
    userId: row.user_id,
    username: row.username,
    displayName: typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name : row.username,
    avatarPath: typeof row.avatar_path === 'string' ? row.avatar_path : null,
    guesses,
    seconds,
    isMe: row.is_me === true,
  };
}

/** Fastest first, ties by name, so the card reads like a little leaderboard. */
export function rankBySeconds(rows: readonly DayResult[]): DayResult[] {
  return rows
    .filter((row) => row.seconds != null)
    .sort((a, b) => a.seconds! - b.seconds! || a.displayName.localeCompare(b.displayName));
}
