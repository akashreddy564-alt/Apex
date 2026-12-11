/**
 * The trail page's info section: where the trailhead is, the next three days
 * of weather and daylight there, and when to start to finish before dark.
 * Weather and sun times come from Open-Meteo (free, no key) for the
 * trailhead, never the phone's location. Pure, so it runs under node tests.
 */

type Coordinate = [number, number] | [number, number, number];

export interface TrailPoint {
  lat: number;
  lon: number;
}

export interface TrailDay {
  /** YYYY-MM-DD in the trailhead's time zone. */
  date: string;
  highF: number;
  lowF: number;
  precipPct: number;
  code: number;
  /** "HH:MM", trailhead local time. */
  sunrise: string | null;
  sunset: string | null;
}

/** The trailhead, or where the mapped line starts when there's no trailhead. */
export function trailheadPoint(trail: {
  trailhead?: [number, number] | null;
  path?: { coordinates: Coordinate[] } | null;
}): TrailPoint | null {
  const point = trail.trailhead ?? trail.path?.coordinates?.[0] ?? null;
  if (!point) return null;
  const [lon, lat] = point;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

/** Turn-by-turn to the trailhead in the phone's own maps app. */
export function directionsUrl(point: TrailPoint, os: string): string {
  const at = `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`;
  return os === 'ios'
    ? `https://maps.apple.com/?daddr=${at}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${at}`;
}

/** Rounded to about a kilometre: the forecast doesn't need the exact point. */
export function trailForecastUrl(point: TrailPoint): string {
  const lat = Math.round(point.lat * 100) / 100;
  const lon = Math.round(point.lon * 100) / 100;
  return (
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat}&longitude=${lon}` +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,sunrise,sunset' +
    '&temperature_unit=fahrenheit&timezone=auto&forecast_days=3'
  );
}

function clock(value: unknown): string | null {
  // Open-Meteo sends "2026-12-11T16:21" in the trailhead's own zone.
  const match = typeof value === 'string' ? /T(\d{2}):(\d{2})/.exec(value) : null;
  return match ? `${match[1]}:${match[2]}` : null;
}

export function parseTrailForecast(body: unknown): TrailDay[] {
  const daily = (body as { daily?: Record<string, unknown[]> } | null)?.daily;
  if (!daily || !Array.isArray(daily.time)) return [];
  const days: TrailDay[] = [];
  daily.time.forEach((date, i) => {
    // A missing value is null, and Number(null) is 0: only real numbers count.
    const num = (value: unknown) => (typeof value === 'number' ? value : Number.NaN);
    const highF = num(daily.temperature_2m_max?.[i]);
    const lowF = num(daily.temperature_2m_min?.[i]);
    const code = num(daily.weather_code?.[i]);
    const precip = num(daily.precipitation_probability_max?.[i]);
    if (typeof date !== 'string' || !Number.isFinite(highF) || !Number.isFinite(lowF) || !Number.isFinite(code)) return;
    days.push({
      date,
      highF,
      lowF,
      precipPct: Number.isFinite(precip) ? precip : 0,
      code,
      sunrise: clock(daily.sunrise?.[i]),
      sunset: clock(daily.sunset?.[i]),
    });
  });
  return days;
}

/** WMO weather code in a few plain words. */
export function skyLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'Rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Snow';
  if (code >= 95) return 'Thunderstorms';
  return 'Mixed';
}

/** "16:21" → "4:21 pm". */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = ((h! + 11) % 12) + 1;
  return `${hour}:${String(m).padStart(2, '0')} ${h! < 12 ? 'am' : 'pm'}`;
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
}

function hhmm(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * The latest start that still finishes before sunset at the usual pace,
 * rounded down to a quarter hour. Null when even a sunrise start wouldn't.
 */
export function latestStart(day: Pick<TrailDay, 'sunrise' | 'sunset'>, typicalSeconds: number | null): string | null {
  if (!day.sunset || !typicalSeconds || typicalSeconds <= 0) return null;
  const start = minutes(day.sunset) - Math.ceil(typicalSeconds / 60);
  const rounded = Math.floor(start / 15) * 15;
  if (rounded < 0 || (day.sunrise && rounded < minutes(day.sunrise))) return null;
  return hhmm(rounded);
}

/** "9h 40m of daylight". */
export function daylightLabel(day: Pick<TrailDay, 'sunrise' | 'sunset'>): string | null {
  if (!day.sunrise || !day.sunset) return null;
  const span = minutes(day.sunset) - minutes(day.sunrise);
  if (span <= 0) return null;
  return `${Math.floor(span / 60)}h ${String(span % 60).padStart(2, '0')}m of daylight`;
}

/** "Today", "Tomorrow", or the weekday, for a forecast date in the list. */
export function dayLabel(index: number, date: string): string {
  if (index === 0) return 'Today';
  if (index === 1) return 'Tomorrow';
  const [y, m, d] = date.split('-').map(Number);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(y!, m! - 1, d!).getDay()]!;
}
