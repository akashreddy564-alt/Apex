/** One trail as a GPX 1.1 file for a watch or another map app. Pure. */
import { pointAlong, trailLine } from './trailLine.ts';

interface GpxTrail {
  name: string;
  region: string;
  source?: 'catalog' | 'user';
  path?: { coordinates: readonly (readonly number[])[] } | null;
  elevation_profile: readonly { distance_m: number; elevation_m: number }[];
}

export interface GpxStop {
  name: string;
  kind: string;
  atM: number;
}

const xml = (value: string) =>
  value
    // Characters XML 1.0 can't hold at all.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function gpxFileName(name: string): string {
  const plain = name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .slice(0, 60);
  return `${plain || 'trail'}.gpx`;
}

export function trailGpx(trail: GpxTrail, stops: readonly GpxStop[] = []): string | null {
  const line = trailLine(trail.path?.coordinates);
  if (!line) return null;
  const profile = trail.elevation_profile;
  const end = profile.length >= 2 ? profile[profile.length - 1].distance_m : 0;
  // The line and its profile were measured separately, so heights are matched by fraction.
  const heightAt = (m: number): number | null => {
    if (!(end > 0)) return null;
    const target = (m / line.lengthM) * end;
    let i = 1;
    while (i < profile.length - 1 && profile[i].distance_m < target) i++;
    const [a, b] = [profile[i - 1], profile[i]];
    const span = b.distance_m - a.distance_m;
    return span > 0 ? a.elevation_m + ((b.elevation_m - a.elevation_m) * (target - a.distance_m)) / span : b.elevation_m;
  };
  const at = ([lon, lat]: readonly number[]) => `lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"`;
  const ele = (m: number) => {
    const height = heightAt(m);
    return height === null ? '' : `<ele>${height.toFixed(1)}</ele>`;
  };
  const osm = trail.source !== 'user';
  const credit = osm
    ? '<copyright author="OpenStreetMap contributors"><license>https://www.openstreetmap.org/copyright</license></copyright>'
    : '';
  const waypoints = stops.map(
    (stop) => `<wpt ${at(pointAlong(line, stop.atM))}>${ele(stop.atM)}<name>${xml(stop.name)}</name><type>${xml(stop.kind)}</type></wpt>`,
  );
  const points = line.points.map((p, i) => `<trkpt ${at(p)}>${ele(line.at[i])}</trkpt>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Apex" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${xml(trail.name)}</name><desc>${xml(trail.region)}</desc>${credit}</metadata>`,
    ...waypoints,
    `<trk><name>${xml(trail.name)}</name><trkseg>`,
    ...points,
    '</trkseg></trk>',
    '</gpx>',
    '',
  ].join('\n');
}
