/**
 * Sunset for a place and day, worked out on the phone (the sunrise equation,
 * good to a couple of minutes), so the hike Live Activity needs no network.
 * Pure.
 */

const RAD = Math.PI / 180;
const J2000 = 2451545.0;
const UNIX_EPOCH_JD = 2440587.5;
const DAY_MS = 86_400_000;

const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);

/**
 * When the sun sets at (lat, lon) on `day`'s calendar date (local to the
 * phone), or null when it doesn't set that day (polar day or night).
 * Longitude is east-positive.
 */
export function sunsetAt(lat: number, lon: number, day: Date): Date | null {
  const noonUtc = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12);
  const n = Math.round(noonUtc / DAY_MS + UNIX_EPOCH_JD - J2000);
  const meanNoon = n - lon / 360;
  const anomaly = (357.5291 + 0.98560028 * meanNoon) % 360;
  const center = 1.9148 * sin(anomaly) + 0.02 * sin(2 * anomaly) + 0.0003 * sin(3 * anomaly);
  const longitude = (anomaly + center + 180 + 102.9372) % 360;
  const transit = J2000 + meanNoon + 0.0053 * sin(anomaly) - 0.0069 * sin(2 * longitude);
  const declination = Math.asin(sin(longitude) * sin(23.4397)) / RAD;
  const cosHour = (sin(-0.833) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination));
  if (cosHour < -1 || cosHour > 1) return null;
  const set = transit + Math.acos(cosHour) / RAD / 360;
  return new Date((set - UNIX_EPOCH_JD) * DAY_MS);
}
