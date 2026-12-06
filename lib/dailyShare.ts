import { apiError } from '@/lib/apiError';
import { mapDayResult, type DayResult } from '@/lib/dailyShareRows';
import { supabase } from '@/lib/supabase';

export * from '@/lib/dailyShareRows';

/**
 * Shares today's Trail Words time with friends and followers. The first share
 * of the day counts; sharing again changes nothing.
 */
export async function shareTrailWords(userId: string, day: string, seconds: number): Promise<void> {
  if (!supabase) throw new Error('Sharing needs an account.');
  const { error } = await supabase
    .from('daily_results')
    .upsert(
      { user_id: userId, game: 'trailwords', puzzle_date: day, seconds: Math.max(1, Math.round(seconds)) },
      { onConflict: 'user_id,game,puzzle_date', ignoreDuplicates: true },
    );
  if (error) throw apiError(error);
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
