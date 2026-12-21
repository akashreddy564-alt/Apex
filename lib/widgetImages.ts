import { requireOptionalNativeModule } from 'expo';
import { Asset } from 'expo-asset';
import { Directory, File } from 'expo-file-system';

/**
 * Pictures the widgets show. A widget can't download anything, so the app
 * puts the files in the folder it shares with the widget extension, ahead of
 * time. Every function returns quietly (null) on builds without widgets.
 */

/** The shared folder as a file:// URI, or null where there is no widget extension. */
function folder(): string | null {
  const widgets = requireOptionalNativeModule<{ widgetsDirectory?: string | null }>('ExpoWidgets');
  return widgets?.widgetsDirectory ?? null;
}

/** The saved file's URI for a widget `Image uiImage`, or null if it isn't there yet. */
export function widgetImagePath(name: string): string | null {
  const dir = folder();
  if (!dir) return null;
  try {
    const file = new File(dir, name);
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

/**
 * Saves a bundled image (a `require()` id) or a URL into the shared folder
 * under `name`, once. Returns its URI, or null if it couldn't be saved.
 */
export async function ensureWidgetImage(name: string, source: number | string): Promise<string | null> {
  const dir = folder();
  if (!dir) return null;
  try {
    const file = new File(dir, name);
    if (file.exists) return file.uri;
    if (typeof source === 'number') {
      const asset = Asset.fromModule(source);
      await asset.downloadAsync();
      if (!asset.localUri) return null;
      new File(asset.localUri).copy(file);
    } else {
      await File.downloadFileAsync(source, file);
    }
    return file.uri;
  } catch {
    return null;
  }
}

/** Deletes saved files whose names start with `prefix`, except those in `keep`. */
export function pruneWidgetImages(prefix: string, keep: readonly string[]): void {
  const dir = folder();
  if (!dir) return;
  try {
    for (const entry of new Directory(dir).list()) {
      if (entry instanceof File && entry.name.startsWith(prefix) && !keep.includes(entry.name)) entry.delete();
    }
  } catch {
    // Nothing to tidy, or the folder went away; the next run tries again.
  }
}
