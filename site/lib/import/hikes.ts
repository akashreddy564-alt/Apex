/** Turns files into hikes ready to review. Everything here runs on the hiker's own device. */
import { gunzipSync, strFromU8, unzipSync } from "fflate";

import { measure, shapeOf, thin, type LonLat } from "./measure.ts";
import { parse } from "./parse.ts";

export const MAX_FILE_BYTES = 60 * 1024 * 1024;
/** All a ZIP may unpack to. */
export const MAX_UNPACKED_BYTES = 400 * 1024 * 1024;
export const MAX_ENTRIES = 12_000;
/** Enough to draw a hike on this page while it is reviewed. The line is never sent or saved. */
export const LINE_POINTS = 160;

export type Doubt =
  /** The file says it was a ride, a run, a drive… */
  | "other-sport"
  /** Too fast to be on foot. */
  | "too-fast"
  /** No times in the file, so it may be a plan, not a hike. */
  | "no-date"
  /** A route drawn beforehand. */
  | "planned";

export interface FoundHike {
  key: string;
  name: string;
  file: string;
  km: number;
  gainM: number | null;
  movingS: number;
  /** The day it started, where it was. Null when the file doesn't say. */
  day: string | null;
  planned: boolean;
  shape: "loop" | "out-and-back" | "point-to-point";
  /** Points left out because nobody could have got there. */
  jumps: number;
  line: LonLat[];
  doubt: Doubt | null;
  sport: string;
}

export type Problem = "not-gps" | "broken" | "too-many-points" | "too-many-tracks" | "too-big" | "too-short" | "fit";
export interface FileProblem {
  file: string;
  why: Problem;
}

const ON_FOOT = /hik|walk|trek|backpack|mountaineer|snowshoe|scrambl|^$|^\d+$|uncategor|other|generic/;

async function fingerprint(parts: (string | number | null)[]): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(parts.join("|")));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The day it was at that place. A file's times are in UTC, so a hike that ended
 * at 8 in the evening in Georgia would otherwise land on the next day. The sun's
 * own hour is within an hour or two of any clock there, and the day can be changed.
 */
export function dayAt(ms: number, lon: number): string {
  return new Date(ms + Math.round(lon / 15) * 3_600_000).toISOString().slice(0, 10);
}

function plainName(file: string): string {
  return (file.split("/").pop() ?? "").replace(/\.(gpx|tcx)(\.gz)?$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80);
}

export async function hikesIn(file: string, xml: string): Promise<{ hikes: FoundHike[]; problems: FileProblem[] }> {
  const read = parse(xml);
  if (!read.ok) return { hikes: [], problems: [{ file, why: read.why }] };
  const hikes: FoundHike[] = [];
  const problems: FileProblem[] = [];
  for (const activity of read.activities) {
    const m = measure(activity.segments, activity.planned);
    if (m.km < 0.2) {
      problems.push({ file, why: "too-short" });
      continue;
    }
    const points = activity.segments.flat();
    const startedAt = m.startedAt === null ? null : new Date(m.startedAt).toISOString();
    const kmh = m.movingS > 0 ? m.km / (m.movingS / 3600) : 0;
    const a = points[0]!;
    const b = points[points.length - 1]!;
    hikes.push({
      key: await fingerprint([startedAt, points.length, a.lon.toFixed(5), a.lat.toFixed(5), b.lon.toFixed(5), b.lat.toFixed(5), m.km]),
      name: activity.name || plainName(file),
      file,
      km: m.km,
      gainM: m.gainM,
      movingS: m.movingS,
      day: m.startedAt === null || activity.planned ? null : dayAt(m.startedAt, a.lon),
      planned: activity.planned,
      shape: shapeOf(points),
      jumps: m.jumps,
      line: thin(points, LINE_POINTS),
      doubt: activity.planned ? "planned" : !ON_FOOT.test(activity.sport) ? "other-sport" : kmh > 9 ? "too-fast" : startedAt === null ? "no-date" : null,
      sport: activity.sport,
    });
  }
  if (read.activities.length === 0) problems.push({ file, why: "not-gps" });
  return { hikes, problems };
}

export interface TextFile {
  file: string;
  /** Unpacked only when it's that file's turn, so years of hikes never sit in memory at once. */
  read: () => string;
}

const isText = (name: string) => /\.(gpx|tcx)(\.gz)?$/i.test(name);
const isFit = (name: string) => /\.fit(\.gz)?$/i.test(name);

/** What's in one chosen file: itself, or everything readable in a ZIP. */
export function open(name: string, bytes: Uint8Array): { files: TextFile[]; problems: FileProblem[] } {
  if (bytes.length > MAX_FILE_BYTES * (/\.zip$/i.test(name) ? 5 : 1)) return { files: [], problems: [{ file: name, why: "too-big" }] };
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!zipped) {
    if (isFit(name)) return { files: [], problems: [{ file: name, why: "fit" }] };
    return { files: [{ file: name, read: () => decode(name, bytes) }], problems: [] };
  }
  const problems: FileProblem[] = [];
  const names: string[] = [];
  let total = 0;
  try {
    // First only the list of contents; nothing is unpacked while this is true.
    unzipSync(bytes, {
      filter: (entry) => {
        if (/(^|\/)(__MACOSX|\.)/.test(entry.name)) return false;
        if (isFit(entry.name)) problems.push({ file: entry.name, why: "fit" });
        if (!isText(entry.name)) return false;
        total += entry.originalSize;
        if (entry.originalSize > MAX_FILE_BYTES) problems.push({ file: entry.name, why: "too-big" });
        else names.push(entry.name);
        return false;
      },
    });
  } catch {
    return { files: [], problems: [{ file: name, why: "broken" }] };
  }
  if (total > MAX_UNPACKED_BYTES || names.length > MAX_ENTRIES) return { files: [], problems: [{ file: name, why: "too-big" }] };
  return {
    files: names.map((entry) => ({
      file: entry,
      read: () => decode(entry, unzipSync(bytes, { filter: (e) => e.name === entry })[entry]!),
    })),
    problems,
  };
}

function decode(name: string, bytes: Uint8Array): string {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return strFromU8(bytes);
  // A .gz says how big it unpacks to in its last four bytes; fflate stops there.
  const size = new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 4, 4).getUint32(0, true);
  if (size > MAX_FILE_BYTES) throw new Error(`${name} is too big`);
  return strFromU8(gunzipSync(bytes, { out: new Uint8Array(size) }));
}
