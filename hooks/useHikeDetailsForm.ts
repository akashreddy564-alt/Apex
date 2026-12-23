import { useEffect, useState } from 'react';

import type { HikeDetails } from '@/components/log/HikeDetailsFields';
import { splitChips } from '@/lib/hikeDetails';
import { editHikePhotos, type PhotoEdit } from '@/lib/editHikePhotos';
import { LIMITS, sanitizeOptional } from '@/lib/sanitize';
import { useTrailCache } from '@/stores/trailCache';
import type { HikeLog } from '@/types/trail';

/** One opening of the form. Uploads started in it stay with it, and with its hike. */
interface PhotoDraft {
  logId: string;
  photos: string[];
  state: 'open' | 'saved' | 'closed';
}

const EMPTY: HikeDetails = { chips: [], gear: [], companions: [] };

/**
 * What you add to a hike by hand: photos, notes, chips, gear, who with, and
 * whether it shows in the feed. Loads when a different hike opens; edits stay
 * here until `patch()` is saved. Photos are kept apart from the rest, because
 * an upload can finish after the form is gone.
 */
export function useHikeDetailsForm(logId: string | null) {
  const log = useTrailCache((s) => (logId ? (s.logs.find((l) => l.id === logId) ?? null) : null));
  const [value, setValue] = useState<HikeDetails>(EMPTY);
  const [draft, setDraft] = useState<PhotoDraft | null>(null);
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
    const opened: PhotoDraft = { logId: log.id, photos: log.photos ?? [], state: 'open' };
    setDraft(opened);
    setPhotos(opened.photos);
    setNotes(log.notes ?? '');
    setHidden(log.hidden === true);
    return () => {
      // Closed without saving: an upload still on its way is dropped with the rest.
      if (opened.state === 'open') opened.state = 'closed';
    };
    // Only when a different hike opens; a sync mid-edit never wipes what you typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logId]);

  const patch = (): Partial<HikeLog> => {
    const { terrain, conditions } = splitChips(value.chips);
    return { terrain, conditions, gear: value.gear, companions: value.companions, notes: sanitizeOptional(notes, LIMITS.notes) };
  };

  /** Changes the photos in this form, or, once it's saved, the hike itself. */
  const changePhotos = (edit: PhotoEdit) => {
    if (!draft || draft.state === 'closed') return;
    if (draft.state === 'saved') {
      editHikePhotos(draft.logId, edit);
      return;
    }
    draft.photos = edit(draft.photos);
    setPhotos(draft.photos);
  };
  /** The photos to save. Any that finish uploading after this go straight onto the hike. */
  const takePhotos = (): string[] => {
    if (draft?.state === 'open') draft.state = 'saved';
    return draft?.photos ?? photos;
  };

  return { log, value, setValue, photos, changePhotos, takePhotos, notes, setNotes, hidden, setHidden, patch };
}
