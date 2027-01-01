/**
 * Reads GPX and TCX text. A small scanner, not an XML parser: it runs in a
 * web worker (which has no DOMParser), never expands entities beyond the five
 * XML has, and never fetches anything a file points at.
 */
import type { Point } from "./measure.ts";

export interface Activity {
  name: string;
  /** The file's own word for the sport, lower case. Empty when it doesn't say. */
  sport: string;
  segments: Point[][];
  /** A route drawn beforehand (<rte>, or a TCX course). Not something anyone has walked yet. */
  planned: boolean;
}

export type ParseResult =
  | { ok: true; activities: Activity[] }
  | { ok: false; why: "not-gps" | "broken" | "too-many-points" | "too-many-tracks" };

/** Limits for one file, checked before anything is measured. */
export const MAX_POINTS = 400_000;
export const MAX_TRACKS = 5_000;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function text(raw: string | undefined): string {
  if (!raw) return "";
  const plain = raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner: string) => inner.replace(/&/g, "&amp;"))
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (whole, dec?: string, hex?: string, name?: string) => {
      if (name) return NAMED[name.toLowerCase()]!;
      const code = dec ? Number(dec) : parseInt(hex!, 16);
      return code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : whole;
    });
  return plain.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/**
 * Each <tag …>…</tag> in a piece of XML, whatever its prefix. The end is
 * looked for once per block, and not again when there is none left, so a file
 * full of unclosed tags takes no longer than a real one.
 */
function* elements(xml: string, tag: string): Generator<{ whole: string; inside: string }> {
  const opening = new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^<>]*)?>`, "gi");
  const closing = new RegExp(`</(?:[\\w-]+:)?${tag}\\s*>`, "gi");
  for (let open = opening.exec(xml); open; open = opening.exec(xml)) {
    if (open[0].endsWith("/>")) continue;
    closing.lastIndex = opening.lastIndex;
    const close = closing.exec(xml);
    if (!close) return;
    yield { whole: xml.slice(open.index, closing.lastIndex), inside: xml.slice(opening.lastIndex, close.index) };
    opening.lastIndex = closing.lastIndex;
  }
}

function inner(xml: string, tag: string): string | undefined {
  for (const e of elements(xml, tag)) return e.inside;
  return undefined;
}

const blocks = (xml: string, tag: string): string[] => Array.from(elements(xml, tag), (e) => e.whole);

function number(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function point(lon: number | null, lat: number | null, ele: number | null, time: string | undefined): Point | null {
  if (lon === null || lat === null || Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
  // Watches write 0,0 until they find themselves.
  if (lon === 0 && lat === 0) return null;
  const at = time ? Date.parse(time.trim()) : NaN;
  const now = Date.now() + 86_400_000;
  return {
    lon,
    lat,
    ele: ele !== null && ele > -500 && ele < 9000 ? ele : null,
    time: Number.isFinite(at) && at > 315_532_800_000 && at < now ? at : null,
  };
}

// What's inside one point is short, even with a watch's extras; the limit keeps broken files quick.
const TRKPT = /<(?:[\w-]+:)?trkpt\s([^<>]*?)(\/>|>([\s\S]{0,4000}?)<\/(?:[\w-]+:)?trkpt\s*>)/gi;
const RTEPT = /<(?:[\w-]+:)?rtept\s([^<>]*?)(\/>|>([\s\S]{0,4000}?)<\/(?:[\w-]+:)?rtept\s*>)/gi;
const LAT = /\blat\s*=\s*["']([^"']*)["']/i;
const LON = /\blon\s*=\s*["']([^"']*)["']/i;
const ELE = /<(?:[\w-]+:)?ele\s*>([^<]*)</i;
const TIME = /<(?:[\w-]+:)?time\s*>([^<]*)</i;

function pointsIn(xml: string, each: RegExp): Point[] {
  const points: Point[] = [];
  for (const m of xml.matchAll(each)) {
    const body = m[3] ?? "";
    const p = point(number(LON.exec(m[1]!)?.[1]), number(LAT.exec(m[1]!)?.[1]), number(ELE.exec(body)?.[1]), TIME.exec(body)?.[1]);
    if (p) points.push(p);
  }
  return points;
}

/** Comments could hide a tag inside them, so they go first. Cut by hand: an unclosed one costs nothing. */
function uncomment(xml: string): string {
  let out = "";
  let at = 0;
  for (let open = xml.indexOf("<!--"); open >= 0; open = xml.indexOf("<!--", at)) {
    const close = xml.indexOf("-->", open + 4);
    if (close < 0) break;
    out += xml.slice(at, open);
    at = close + 3;
  }
  return at ? out + xml.slice(at) : xml;
}

/** GPX 1.0 and 1.1 use the same names for everything read here. */
function gpx(xml: string): ParseResult {
  const activities: Activity[] = [];
  let total = 0;
  const fallback = text(inner(inner(xml, "metadata") ?? "", "name"));
  // One <trk> is one outing; its <trkseg>s are split by pauses. Gaia puts
  // every hike you ever recorded in one file, one <trk> each.
  for (const trk of blocks(xml, "trk")) {
    const head = trk.slice(0, trk.search(/<(?:[\w-]+:)?trkseg[\s>]/i) >>> 0);
    const segments = blocks(trk, "trkseg").map((seg) => {
      const points = pointsIn(seg, TRKPT);
      total += points.length;
      return points;
    });
    if (total > MAX_POINTS) return { ok: false, why: "too-many-points" };
    const kept = segments.filter((s) => s.length > 1);
    if (kept.length > 0) activities.push({ name: text(inner(head, "name")) || fallback, sport: text(inner(head, "type")).toLowerCase(), segments: kept, planned: false });
    if (activities.length > MAX_TRACKS) return { ok: false, why: "too-many-tracks" };
  }
  for (const rte of blocks(xml, "rte")) {
    const points = pointsIn(rte, RTEPT);
    total += points.length;
    if (total > MAX_POINTS) return { ok: false, why: "too-many-points" };
    // Before its first point: a point has a name of its own.
    const head = rte.slice(0, rte.search(/<(?:[\w-]+:)?rtept[\s>]/i) >>> 0);
    if (points.length > 1) activities.push({ name: text(inner(head, "name")) || fallback, sport: "", segments: [points], planned: true });
    if (activities.length > MAX_TRACKS) return { ok: false, why: "too-many-tracks" };
  }
  return { ok: true, activities };
}

function tcx(xml: string): ParseResult {
  const activities: Activity[] = [];
  let total = 0;
  for (const act of blocks(xml, "Activity")) {
    const segments = blocks(act, "Track").map((track) =>
      blocks(track, "Trackpoint").flatMap((tp) => {
        const p = point(number(inner(tp, "LongitudeDegrees")), number(inner(tp, "LatitudeDegrees")), number(inner(tp, "AltitudeMeters")), inner(tp, "Time"));
        return p ? [p] : [];
      }),
    );
    total += segments.reduce((n, s) => n + s.length, 0);
    if (total > MAX_POINTS) return { ok: false, why: "too-many-points" };
    const kept = segments.filter((s) => s.length > 1);
    const sport = /\bSport\s*=\s*["']([^"']*)["']/i.exec(act.slice(0, 200))?.[1] ?? "";
    // "Other" is what Garmin writes for a hike in this format.
    if (kept.length > 0) activities.push({ name: text(inner(act, "Notes")), sport: sport.toLowerCase() === "other" ? "" : sport.toLowerCase(), segments: kept, planned: false });
    if (activities.length > MAX_TRACKS) return { ok: false, why: "too-many-tracks" };
  }
  return { ok: true, activities };
}

export function parse(raw: string): ParseResult {
  const xml = uncomment(raw);
  // Nothing real has these, and they're how a small file becomes a huge one.
  if (/<!(?:DOCTYPE|ENTITY)/i.test(xml)) return { ok: false, why: "broken" };
  const start = xml.slice(0, 5000);
  if (/<(?:[\w-]+:)?gpx[\s>]/i.test(start)) return /<\/(?:[\w-]+:)?gpx\s*>\s*$/i.test(xml) ? gpx(xml) : { ok: false, why: "broken" };
  if (/<TrainingCenterDatabase[\s>]/i.test(start)) return tcx(xml);
  return { ok: false, why: "not-gps" };
}
