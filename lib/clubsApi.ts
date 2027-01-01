import { AppError, isOffline } from '@/lib/apiError';
import type { Found } from '@/lib/clubs/club';
import { supabase } from '@/lib/supabase';

/** Said instead of the app's usual offline line: nothing about a club is ever queued. */
const OFFLINE = 'You’re offline, or Apex can’t be reached. Check your connection and try again. Changes aren’t saved for later.';
const GIVE_UP_MS = 20_000;

/**
 * Calls one of the clubs functions as the signed-in hiker. The database decides
 * what they may see and do. A write that can't get through fails here and now:
 * sent later, it could undo something, or reach a club they've since left.
 */
export async function clubCall<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw new AppError('Clubs need the online version of Apex.', 'other');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new AppError(OFFLINE, 'offline')), GIVE_UP_MS);
  });
  const { data, error } = await Promise.race([supabase.rpc(name, args), tooLong]).finally(() => clearTimeout(timer));
  if (!error) return data as T;
  if (isOffline(error)) throw new AppError(OFFLINE, 'offline');
  if (error.code === 'P0429' || /rate_limited/.test(error.message)) throw new AppError('That’s a lot of tries. Wait a few minutes, then try again.', 'rate_limited');
  // P0001 is how our own functions say something to a person. The rest is for us.
  throw new AppError(error.code === 'P0001' && error.message ? error.message.replace(/([^.!?])$/, '$1.') : 'Something went wrong. Try again.', 'other');
}

export interface Results {
  routes: Found[];
  total: number;
  unsure: Found[];
  unsure_total: number;
}

export interface HistoryRow {
  id: string;
  source: 'recorded' | 'logged' | 'import' | 'club';
  provider: string | null;
  title: string;
  hiked_on: string | null;
  distance_m: number | null;
  gain_m: number | null;
  trail_id: string | null;
}
const FROM: Record<string, string> = { alltrails: 'AllTrails', garmin: 'Garmin', gaia: 'Gaia GPS', hiiker: 'HiiKER', strava: 'Strava', apple: 'Apple Health', other: 'a file' };
/** Where a hike came from. A club outing is only ever what you answered yourself. */
export const sourceLine = (h: Pick<HistoryRow, 'source' | 'provider'>): string =>
  h.source === 'recorded' ? 'Recorded in Apex' : h.source === 'logged' ? 'Logged in Apex' : h.source === 'club' ? `You said you went, with ${h.provider}` : `Imported from ${FROM[h.provider ?? 'other'] ?? 'a file'}`;

/** "2026-12-26" as "Sat, Dec 26". The day is the club's, so it never shifts with the phone's time zone. */
export function dayLine(day: string, year = new Date().getFullYear()): string {
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() !== year && { year: 'numeric' }) });
}

/** Only the site's name, so people see where a link goes. Null for anything but https. */
export function signupHost(url: string | null): string | null {
  const at = /^https:\/\/([^/?#@\s]+)([/?#]|$)/i.exec(url ?? '');
  return at ? at[1]!.toLowerCase() : null;
}
