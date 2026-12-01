import { supabase } from '@/lib/supabase';

import { parsePeakField, type PeakField } from './field';

/** Post today's reading count. The first one sticks. No-ops without an account. */
export async function submitPeakLine(day: string, readings: number): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  await supabase.rpc('peakline_submit', { day_key: day, readings });
}

/** The day's aggregate, or null when there is no server or the call fails. */
export async function fetchPeakField(day: string): Promise<PeakField | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  const { data: payload, error } = await supabase.rpc('peakline_day', { day_key: day });
  if (error) return null;
  return parsePeakField(payload);
}
