import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { readTileKey, tileUrl, trailTiles, type Tile } from '@/lib/offlineTiles';

/**
 * A trail's map squares on the phone, one folder per trail. In the documents
 * folder, not the cache: iOS empties the cache when it likes, and a map is
 * needed exactly when it can't be fetched again.
 */

/** A phone build: the browser has nowhere to keep them. */
export const canSaveMaps = Platform.OS !== 'web';

const AT_ONCE = 6;
/** A square that fails this often is left out; more than a few left out is a failed save. */
const TRIES = 3;
const MISSING_OK = 0.03;

const root = () => new Directory(Paths.document, 'offline-maps');
/** Trail ids are UUIDs, or slugs for a hiker's own: nothing that could leave the folder. */
const folderOf = (trailId: string) => new Directory(root(), trailId.replace(/[^\w-]/g, '_'));
const fileOf = (folder: Directory, { z, x, y }: Tile) => new File(folder, `${z}-${x}-${y}.jpg`);

export class SaveStopped extends Error {}

/**
 * Downloads every square of the trail. What is already there is kept, so
 * trying again goes on where it stopped. Returns the bytes on the phone.
 */
export async function downloadMap(
  trailId: string,
  path: readonly (readonly number[])[],
  onProgress: (done: number, total: number) => void,
  stopped: () => boolean,
): Promise<number> {
  const tiles = trailTiles(path);
  if (tiles.length === 0) throw new Error('no route');
  const folder = folderOf(trailId);
  folder.create({ intermediates: true, idempotent: true });
  let next = 0;
  let done = 0;
  let missing = 0;
  let bytes = 0;
  const worker = async () => {
    while (next < tiles.length) {
      if (stopped()) throw new SaveStopped();
      if (missing > Math.max(2, tiles.length * MISSING_OK)) throw new Error('squares missing');
      const tile = tiles[next++]!;
      const file = fileOf(folder, tile);
      for (let i = 0; i < TRIES && !file.exists; i++) {
        try {
          await File.downloadFileAsync(tileUrl(tile), file, { idempotent: true });
        } catch {
          if (stopped()) throw new SaveStopped();
          await new Promise((again) => setTimeout(again, 400 * (i + 1)));
        }
      }
      if (file.exists) bytes += file.size ?? 0;
      else missing++;
      onProgress(++done, tiles.length);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (missing > Math.max(2, tiles.length * MISSING_OK)) throw new Error('squares missing');
  return bytes;
}

/** Whether the trail's folder is there with something in it. A phone moved to a new one may have lost it. */
export function hasMap(trailId: string): boolean {
  if (!canSaveMaps) return false;
  try {
    const folder = folderOf(trailId);
    return folder.exists && folder.list().length > 0;
  } catch {
    return false;
  }
}

/** Squares as base64 for the map page; null for one that wasn't saved. */
export async function readTiles(trailId: string, keys: readonly string[]): Promise<Record<string, string | null>> {
  const folder = folderOf(trailId);
  const read = await Promise.all(
    keys.map(async (key): Promise<[string, string | null]> => {
      const tile = readTileKey(key);
      if (!tile) return [key, null];
      try {
        const file = fileOf(folder, tile);
        return [key, file.exists ? await file.base64() : null];
      } catch {
        return [key, null];
      }
    }),
  );
  return Object.fromEntries(read);
}

export function deleteAllMaps(): void {
  if (!canSaveMaps) return;
  try {
    if (root().exists) root().delete();
  } catch {
    // The list is already empty, so nothing opens what is left.
  }
}

export function deleteMap(trailId: string): void {
  if (!canSaveMaps) return;
  try {
    const folder = folderOf(trailId);
    if (folder.exists) folder.delete();
  } catch {
    // Nothing to delete, or it's in use: the next save writes over it.
  }
}
