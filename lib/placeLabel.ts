/**
 * "North Bend, WA": where a hiker's own trail is. Typed by the hiker, or
 * guessed from the first GPS fix of a recording.
 */
import type { Trail } from '@/types/trail';

import { sanitizeText } from './sanitize.ts';
import { USER_TRAIL_REGION } from './userTrail.ts';

export const PLACE_MAX = 40;

export const US_STATES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO',
  connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY',
  louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH',
  'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND',
  ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
  'puerto rico': 'PR',
};

/** A typed place, trimmed and capped; null when blank. */
export function cleanPlace(raw: string): string | null {
  const place = sanitizeText(raw, { max: PLACE_MAX });
  return place.length > 0 ? place : null;
}

/** The fields of `expo-location`'s reverse geocode that a label is made from. */
export interface GeocodedPlace {
  city?: string | null;
  subregion?: string | null;
  district?: string | null;
  region?: string | null;
  country?: string | null;
  isoCountryCode?: string | null;
}

/** "North Bend, WA" in the US, "Banff, Alberta" elsewhere; null when nothing usable. */
export function formatPlace(place: GeocodedPlace | null | undefined): string | null {
  if (!place) return null;
  const town = place.city || place.district || place.subregion || null;
  const us = place.isoCountryCode?.toUpperCase() === 'US';
  let area = place.region || null;
  if (area && us) area = US_STATES[area.trim().toLowerCase()] ?? area;
  if (!area) area = us ? null : place.country || null;
  const parts = [town, area].map((p) => p?.trim()).filter((p): p is string => !!p);
  if (parts.length === 2 && parts[0] === parts[1]) parts.pop();
  return parts.length > 0 ? cleanPlace(parts.join(', ')) : null;
}

/** True when this trail shows no place yet (blank or the "Your trail" stand-in). */
export function lacksPlace(trail: Pick<Trail, 'region'>): boolean {
  const region = trail.region?.trim() ?? '';
  return region.length === 0 || region === USER_TRAIL_REGION;
}

/** One row of a place search: the label to store, and a line to tell twins apart. */
export interface PlaceHit {
  id: string;
  label: string;
  detail: string;
}

interface MapboxFeature {
  id?: unknown;
  properties?: {
    mapbox_id?: unknown;
    name?: unknown;
    place_formatted?: unknown;
    context?: {
      region?: { name?: unknown; region_code?: unknown };
      country?: { name?: unknown; country_code?: unknown };
    };
  };
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);

/** Mapbox Geocoding v6 results as "North Bend, WA" rows, without repeats. */
export function placeHits(json: unknown): PlaceHit[] {
  const features = (json as { features?: unknown })?.features;
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  const hits: PlaceHit[] = [];
  for (const raw of features as MapboxFeature[]) {
    const p = raw?.properties;
    const name = str(p?.name);
    if (!name) continue;
    const iso = str(p?.context?.country?.country_code)?.toUpperCase() ?? null;
    const regionCode = str(p?.context?.region?.region_code);
    const label = formatPlace({
      city: name,
      region: iso === 'US' && regionCode ? regionCode : str(p?.context?.region?.name),
      country: str(p?.context?.country?.name),
      isoCountryCode: iso,
    });
    if (!label || seen.has(label)) continue;
    seen.add(label);
    hits.push({
      id: str(p?.mapbox_id) ?? str(raw?.id) ?? label,
      label,
      detail: str(p?.place_formatted) ?? '',
    });
  }
  return hits;
}
