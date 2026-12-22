import { useEffect, useState } from 'react';

import type { HikeDetails } from '@/components/log/HikeDetailsFields';
import { splitChips } from '@/lib/hikeDetails';
import { LIMITS, sanitizeOptional } from '@/lib/sanitize';
import { useTrailCache } from '@/stores/trailCache';
import type { HikeLog } from '@/types/trail';

const EMPTY: HikeDetails = { chips: [], gear: [], companions: [] };

/**
 * What you add to a hike by hand: photos, notes, chips, gear, who with, and
 * whether it shows in the feed. Loads when a different hike opens; edits stay
 * here until `patch()` is saved.
 */
export function useHikeDetailsForm(logId: string | null) {
  const log = useTrailCache((s) => (logId ? (s.logs.find((l) => l.id === logId) ?? null) : null));
  const [value, setValue] = useState<HikeDetails>(EMPTY);
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!log) return;
    setValue({
      chips: [...(log.terrain ?? []), ...(log.conditions ?? [])],
      gear: log.gear ?? [],
      companions: log.companions ?? [],
    });
    setPhotos(log.photos ?? []);
    setNotes(log.notes ?? '');
    setHidden(log.hidden === true);
    // Only when a different hike opens; a sync mid-edit never wipes what you typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logId]);

  const patch = (): Partial<HikeLog> => {
    const { terrain, conditions } = splitChips(value.chips);
    return { terrain, conditions, gear: value.gear, companions: value.companions, photos, notes: sanitizeOptional(notes, LIMITS.notes) };
  };

  return { log, value, setValue, photos, setPhotos, notes, setNotes, hidden, setHidden, patch };
}
