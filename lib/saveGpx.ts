import { File, Paths } from 'expo-file-system';

import { shareFile } from '@/lib/shareFile';

/** Writes the GPX to the phone's cache and opens the share sheet: Files, a watch app, another map app. */
export async function saveGpx(name: string, gpx: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(gpx);
  await shareFile(file.uri, { mimeType: 'application/gpx+xml', UTI: 'com.topografix.gpx', dialogTitle: 'Save this trail' });
}
