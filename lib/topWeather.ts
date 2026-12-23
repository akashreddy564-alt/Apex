/**
 * Weather at a trail's highest point, when it's far enough above the trailhead
 * to matter. Open-Meteo corrects temperature for the height we ask for, but not
 * wind: its 10 m gusts came back the same at 4,355 m and 4,413 m. So the wind
 * here is the stronger of that gust and the open-air wind at the pressure level
 * nearest the top. Pure.
 */
import { pointAlong, trailLine } from './trailLine.ts';

interface Sample {
  distance_m: number;
  elevation_m: number;
}

export interface TopPoint {
  lat: number;
  lon: number;
  elevationM: number;
}

export interface TopDay {
  date: string;
  highF: number;
  lowF: number;
  feelsLowF: number | null;
  windMph: number | null;
  snowIn: number;
}

/** About 1,000 ft: below this the trailhead's forecast is close enough. */
const MIN_RISE_M = 300;
/** Pressure levels and their usual heights in metres (Open-Meteo's own table). */
const LEVELS: readonly [hPa: number, m: number][] = [
  [900, 1000],
  [850, 1500],
  [800, 1900],
  [700, 3000],
  [600, 4200],
  [500, 5600],
];

export function topPoint(trail: {
  path?: { coordinates: readonly (readonly number[])[] } | null;
  elevation_profile: readonly Sample[];
}): TopPoint | null {
  const line = trailLine(trail.path?.coordinates);
  const profile = trail.elevation_profile;
  if (!line || profile.length < 2) return null;
  const end = profile[profile.length - 1].distance_m;
  if (!(end > 0)) return null;
  const top = profile.reduce((a, b) => (b.elevation_m > a.elevation_m ? b : a));
  const low = Math.min(...profile.map((p) => p.elevation_m));
  if (top.elevation_m - low < MIN_RISE_M) return null;
  const [lon, lat] = pointAlong(line, (top.distance_m / end) * line.lengthM);
  return { lat, lon, elevationM: Math.round(top.elevation_m) };
}

export function windLevel(elevationM: number): number | null {
  if (elevationM < 750) return null;
  return LEVELS.reduce((a, b) => (Math.abs(b[1] - elevationM) < Math.abs(a[1] - elevationM) ? b : a))[0];
}

export function topForecastUrl(top: TopPoint): string {
  const level = windLevel(top.elevationM);
  return (
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${top.lat.toFixed(2)}&longitude=${top.lon.toFixed(2)}&elevation=${top.elevationM}` +
    '&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_min,wind_gusts_10m_max,snowfall_sum' +
    (level ? `&hourly=wind_speed_${level}hPa` : '') +
    '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&forecast_days=3'
  );
}

export function parseTopForecast(body: unknown): TopDay[] {
  const { daily, hourly } = (body ?? {}) as { daily?: Record<string, unknown[]>; hourly?: Record<string, unknown[]> };
  if (!daily || !Array.isArray(daily.time)) return [];
  const windKey = Object.keys(hourly ?? {}).find((key) => key.startsWith('wind_speed_'));
  const aloft = new Map<string, number>();
  if (windKey && Array.isArray(hourly?.time)) {
    hourly.time.forEach((time, i) => {
      const wind = hourly[windKey]?.[i];
      if (typeof time !== 'string' || typeof wind !== 'number') return;
      const day = time.slice(0, 10);
      aloft.set(day, Math.max(aloft.get(day) ?? 0, wind));
    });
  }
  const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  return daily.time.flatMap((date, i): TopDay[] => {
    const highF = num(daily.temperature_2m_max?.[i]);
    const lowF = num(daily.temperature_2m_min?.[i]);
    if (typeof date !== 'string' || highF === null || lowF === null) return [];
    const winds = [num(daily.wind_gusts_10m_max?.[i]), aloft.get(date) ?? null].filter((w): w is number => w !== null);
    return [
      {
        date,
        highF,
        lowF,
        feelsLowF: num(daily.apparent_temperature_min?.[i]),
        windMph: winds.length > 0 ? Math.max(...winds) : null,
        snowIn: num(daily.snowfall_sum?.[i]) ?? 0,
      },
    ];
  });
}

/** "-8°" with a real minus sign, and never "-0°". */
export function degrees(f: number): string {
  const n = Math.round(f);
  return n < 0 ? `−${-n}°` : `${Math.abs(n)}°`;
}

/** Snow worth a line: "3 in snow", "Under 1 in snow", or null. */
export function snowLabel(inches: number): string | null {
  if (inches < 0.1) return null;
  return inches < 1 ? 'Under 1 in snow' : `${Math.round(inches)} in snow`;
}
