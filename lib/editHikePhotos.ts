import { pushLog } from '@/lib/remoteSync';
import { useTrailCache } from '@/stores/trailCache';

/** One change to a list of photos, applied to whatever the list is by then. */
export type PhotoEdit = (photos: string[]) => string[];

/**
 * Changes the photos on a saved hike and syncs it. Works from the hike as it is
 * now, so an upload that finishes late can't undo what happened meanwhile.
 */
export function editHikePhotos(logId: string, edit: PhotoEdit): void {
  const find = () => useTrailCache.getState().logs.find((log) => log.id === logId);
  const before = find();
  // Deleted while the photo was uploading.
  if (!before) return;
  useTrailCache.getState().updateLog(logId, { photos: edit(before.photos ?? []) });
  const after = find();
  if (after) void pushLog(after);
}
