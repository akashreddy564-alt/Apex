/** Official alerts from the US National Weather Service for a trail's points. Pure. */
export interface WeatherAlert {
  id: string;
  event: string;
  severity: number;
  /** When it ends, as the service wrote it, with its own offset. */
  until: string | null;
}

interface Point {
  lat: number;
  lon: number;
}

const SEVERITY: Record<string, number> = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 1 };

/** Two decimals: about a kilometre, like the forecast. */
export function alertsUrl(point: Point): string {
  const round = (n: number) => String(Math.round(n * 100) / 100);
  return `https://api.weather.gov/alerts/active?point=${round(point.lat)},${round(point.lon)}`;
}

/** The service's own page for this spot, where the full alert text is. */
export function alertsPage(point: Point): string {
  return `https://forecast.weather.gov/MapClick.php?lat=${point.lat.toFixed(2)}&lon=${point.lon.toFixed(2)}`;
}

/** Throws on a body that isn't an alert list: "couldn't check" must never read as "no alerts". */
export function parseAlerts(bodies: unknown[], now: number): WeatherAlert[] {
  const byKey = new Map<string, WeatherAlert>();
  for (const body of bodies) {
    const features = (body as { features?: unknown } | null)?.features;
    if (!Array.isArray(features)) throw new Error('not an alert list');
    for (const feature of features) {
      const p = (feature as { properties?: Record<string, unknown> } | null)?.properties;
      if (!p || typeof p.event !== 'string' || p.status !== 'Actual' || p.messageType === 'Cancel') continue;
      const until = typeof p.ends === 'string' ? p.ends : typeof p.expires === 'string' ? p.expires : null;
      if (until && Date.parse(until) <= now) continue;
      const alert = { id: String(p.id ?? p.event), event: p.event, severity: SEVERITY[String(p.severity)] ?? 0, until };
      // The same warning often comes once per zone: one line each, the longest-lasting.
      const seen = byKey.get(alert.event);
      if (!seen || Date.parse(alert.until ?? '') > Date.parse(seen.until ?? '')) byKey.set(alert.event, alert);
    }
  }
  return [...byKey.values()].sort((a, b) => b.severity - a.severity);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Until Thu 9:30 pm", in the alert's own time zone, whatever the phone's is. */
export function untilLabel(until: string | null): string | null {
  const match = until ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(until) : null;
  if (!match) return null;
  const [y, mo, d, h, m] = match.slice(1).map(Number);
  const day = DAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return `Until ${day} ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
