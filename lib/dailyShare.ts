import { apiError } from '@/lib/apiError';
import { mapDayResult, type DayResult } from '@/lib/dailyShareRows';
import { supabase } from '@/lib/supabase';

export * from '@/lib/dailyShareRows';

/**
 * Shares today's Trail Words time with friends and followers. The first share
 * of the day counts; sharing again changes nothing.
 */
export async function shareTrailWords(userId: string, day: string, seconds: number, streak?: number): Promise<void> {
  if (!supabase) throw new Error('Sharing needs an account.');
  const row: Record<string, unknown> = {
    user_id: userId,
    game: 'trailwords',
    puzzle_date: day,
    seconds: Math.max(1, Math.round(seconds)),
  };
  // The streak it had today, shown on the post and the friends row.
  if (streak != null && Number.isFinite(streak)) row.streak = Math.min(3650, Math.max(0, Math.round(streak)));
  const upsert = () =>
    supabase!.from('daily_results').upsert(row, { onConflict: 'user_id,game,puzzle_date', ignoreDuplicates: true });
  let { error } = await upsert();
  if (error && /streak/.test(error.message)) {
    // 045 hasn't run yet. Share the time; the streak just doesn't show.
    delete row.streak;
    ({ error } = await upsert());
  }
  if (error) throw apiError(error);
}

/** Switchback streaks of people you follow, by user id; only live ones. */
export async function fetchFollowedStreaks(today: string): Promise<Map<string, number>> {
  if (!supabase) return new Map();
  const { data, error } = await supabase.rpc('followed_streaks', { today });
  // Before 045 the function doesn't exist: no badges, nothing breaks.
  if (error) return new Map();
  const out = new Map<string, number>();
  for (const row of (data ?? []) as { user_id?: unknown; streak?: unknown }[]) {
    if (typeof row.user_id === 'string' && typeof row.streak === 'number' && row.streak >= 2) out.set(row.user_id, row.streak);
  }
  return out;
}

/** Who shared a game's result that day (you, friends, people you follow). */
export async function fetchDayResults(game: 'trailwords' | 'summit', day: string): Promise<DayResult[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('daily_results_day', { game_name: game, day });
  if (error) throw apiError(error);
  return ((data ?? []) as Record<string, unknown>[])
    .map(mapDayResult)
    .filter((row): row is DayResult => row !== null);
}
