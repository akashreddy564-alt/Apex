import * as Location from 'expo-location';

import { formatPlace } from './placeLabel.ts';

/** A slow or offline lookup gives up rather than hold the screen. */
const GEOCODE_WAIT_MS = 2500;

/** "North Bend, WA" for a point, or null when offline, slow or unsupported (web). */
export async function placeName(latitude: number, longitude: number): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), GEOCODE_WAIT_MS);
    });
    const result = await Promise.race([Location.reverseGeocodeAsync({ latitude, longitude }), timeout]);
    return formatPlace(result?.[0]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
