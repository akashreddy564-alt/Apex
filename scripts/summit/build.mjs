#!/usr/bin/env node
/**
 * Builds Summit's landmark catalog from scripts/summit/seeds.mjs.
 *
 *   node scripts/summit/build.mjs            fetch facts and photos, write data/landmarks.json
 *   node scripts/summit/build.mjs --offline  rebuild the JSON from the cache only
 *
 * For each seed, from public Wikimedia APIs:
 *   Wikipedia  coordinates, the lead photo (only if Wikipedia marks it free), a short extract
 *   Wikidata   elevation (P2044), country (P17), region (P131)
 *   Commons    photo size, author and licence
 *   Pageviews  a year of views, the "is it famous" check
 * Then each photo is downloaded once, resized to 1080 px with `sips`, and
 * kept in scripts/summit/photos/ for upload.mjs.
 *
 * A seed that fails a rule is left out and listed at the end, never guessed at.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CUTOVER, extendSchedule } from '../../lib/landmarks.ts';
import { dayNumber } from '../../lib/summit.ts';

import { SEEDS } from './seeds.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CACHE = join(HERE, 'cache');
const PHOTOS = join(HERE, 'photos');
const OUT = join(ROOT, 'data', 'landmarks.json');
const OFFLINE = process.argv.includes('--offline');

/** A generic client name, as Wikimedia asks. */
const UA = 'ApexSummitCatalog/1.0 (daily landmark game; catalog build script)';
/**
 * A year of English Wikipedia views below this and the place is too obscure
 * to name from a photo. Natural landmarks read low next to cities and people
 * (Seljalandsfoss ~23k), so this is a floor, not a ranking. The hint
 * ladder, not fame alone, is what keeps every day solvable.
 */
const MIN_VIEWS = 12_000;
/** Wide enough for a phone screen at 3x (the photo shows about 360 pt wide). */
const MIN_PHOTO_WIDTH = 900;
/** Free licences only: Creative Commons BY/BY-SA/0, public domain, Free Art License, plain attribution. Not GFDL (it needs the full licence text shipped). */
const LICENCES = [/^cc0/i, /^public domain/i, /^pd/i, /^cc by(-sa)? \d(\.\d)?/i, /^fal$/i, /^attribution$/i, /^copyrighted free use$/i];

mkdirSync(CACHE, { recursive: true });
mkdirSync(PHOTOS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const key = join(CACHE, createHash('sha1').update(url).digest('hex') + '.json');
  if (existsSync(key)) return JSON.parse(readFileSync(key, 'utf8'));
  if (OFFLINE) throw new Error(`offline and not cached: ${url}`);
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (res.status === 429 || res.status >= 500) {
      // Honour the server's Retry-After when it sends one.
      const wait = Number(res.headers.get('retry-after'));
      await sleep(Number.isFinite(wait) && wait > 0 ? wait * 1000 + 500 : 3000 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const json = await res.json();
    writeFileSync(key, JSON.stringify(json));
    await sleep(250);
    return json;
  }
  throw new Error(`gave up: ${url}`);
}

const chunk = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

function slug(name) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function stripHtml(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Wikipedia: page, coordinates, free lead image, Wikidata id, a few intro sentences. */
async function fetchPages(titles) {
  const out = new Map();
  for (const batch of chunk(titles, 20)) {
    const url =
      'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1' +
      '&prop=coordinates|pageprops|extracts&colimit=max&exintro=1&explaintext=1&exlimit=20&exsentences=4' +
      `&titles=${encodeURIComponent(batch.join('|'))}`;
    const json = await getJson(url);
    const back = new Map();
    for (const r of json.query.normalized ?? []) back.set(r.to, r.from);
    for (const r of json.query.redirects ?? []) back.set(r.to, back.get(r.from) ?? r.from);
    for (const page of json.query.pages) {
      const asked = back.get(page.title) ?? page.title;
      out.set(asked, page);
    }
  }
  return out;
}

async function fetchEntities(ids) {
  const out = new Map();
  for (const batch of chunk([...new Set(ids)].filter(Boolean), 25)) {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims|labels&languages=en&ids=${batch.join('|')}`;
    const json = await getJson(url);
    for (const [id, entity] of Object.entries(json.entities ?? {})) out.set(id, entity);
  }
  return out;
}

const claim = (entity, prop) => entity?.claims?.[prop]?.find((c) => c.rank !== 'deprecated')?.mainsnak?.datavalue?.value;

function elevationOf(entity) {
  const value = claim(entity, 'P2044');
  if (!value) return null;
  const amount = Number(value.amount);
  if (!Number.isFinite(amount)) return null;
  if (value.unit?.endsWith('/Q3710')) return Math.round(amount * 0.3048);
  return Math.round(amount);
}

async function fetchFiles(names) {
  const out = new Map();
  for (const batch of chunk([...new Set(names)], 40)) {
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo' +
      '&iiprop=url|size|mime|extmetadata&iiurlwidth=1600' +
      `&titles=${encodeURIComponent(batch.map((n) => `File:${n}`).join('|'))}`;
    const json = await getJson(url);
    const back = new Map();
    for (const r of json.query.normalized ?? []) back.set(r.to, r.from);
    for (const page of json.query.pages) out.set((back.get(page.title) ?? page.title).replace(/^File:/, ''), page);
  }
  return out;
}

async function yearOfViews(title) {
  const t = encodeURIComponent(title.replace(/ /g, '_'));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/monthly/2025110100/2026103100`;
  const json = await getJson(url);
  return json.items.reduce((sum, item) => sum + item.views, 0);
}

/** The intro minus its first sentence (which names the place), with every name blanked. */
function clueFrom(extract, names) {
  const sentences = String(extract ?? '')
    .replace(/\s*\([^)]*\)/g, '')
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
  const words = new Set();
  for (const name of names) {
    for (const w of name.split(/[\s,/()-]+/)) {
      if (w.length >= 4 && !/^(mount|falls|lake|canyon|glacier|cliffs|national|park|river|island|bay|peak|rock|arch|the)$/i.test(w)) words.add(w);
    }
  }
  const blank = (s) => {
    let out = s;
    for (const n of [...names].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(`(\\bthe )?${escape(n)}`, 'gi'), 'this place');
    for (const w of words) out = out.replace(new RegExp(`\\b${escape(w)}\\w*`, 'gi'), '…');
    return out.charAt(0).toUpperCase() + out.slice(1);
  };
  for (const s of sentences.slice(1)) {
    const text = blank(s);
    // A name blanked mid-sentence ("in this place National Park") reads oddly and half-gives it away.
    if (/.this place/i.test(text.slice(1))) continue;
    if (text.length >= 40 && text.length <= 200) return text;
  }
  return null;
}

function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resizePhoto(id, url) {
  const final = join(PHOTOS, `${id}.jpg`);
  if (existsSync(final)) return final;
  if (OFFLINE) return null;
  const raw = join(CACHE, `${id}.src`);
  // Commons rate-limits bursts: back off and retry rather than drop the landmark.
  execFileSync('curl', ['-sSfL', '--retry', '6', '--retry-delay', '8', '--retry-all-errors', '-A', UA, '-o', raw, url]);
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '-Z', '1080', raw, '--out', final], { stdio: 'ignore' });
  return final;
}

async function main() {
  const pages = await fetchPages(SEEDS.map(([title]) => title));
  const entityIds = [...pages.values()].map((p) => p.pageprops?.wikibase_item);
  const entities = await fetchEntities(entityIds);
  // Labels for countries and regions.
  const placeIds = [];
  for (const e of entities.values()) {
    const country = claim(e, 'P17');
    const region = claim(e, 'P131');
    if (country?.id) placeIds.push(country.id);
    if (region?.id) placeIds.push(region.id);
  }
  const places = await fetchEntities(placeIds);
  const label = (id) => places.get(id)?.labels?.en?.value ?? null;

  const fileNames = SEEDS.map(([title, , opts]) => opts.photo ?? pages.get(title)?.pageprops?.page_image_free).filter(Boolean);
  const files = await fetchFiles(fileNames);

  const landmarks = [];
  const problems = [];
  for (const [title, kind, opts] of SEEDS) {
    const page = pages.get(title);
    const why = (msg) => problems.push(`${title}: ${msg}`);
    if (!page || page.missing) {
      why('no Wikipedia page');
      continue;
    }
    const entity = entities.get(page.pageprops?.wikibase_item);
    const p625 = claim(entity, 'P625');
    const coord =
      page.coordinates?.[0] ?? (p625 ? { lat: p625.latitude, lon: p625.longitude } : opts.coords ? { lat: opts.coords[0], lon: opts.coords[1] } : null);
    if (!coord) {
      why('no coordinates');
      continue;
    }
    const fileName = opts.photo ?? page.pageprops?.page_image_free;
    if (!fileName) {
      why('no free lead photo (set `photo` in the seed)');
      continue;
    }
    const info = files.get(fileName)?.imageinfo?.[0];
    if (!info) {
      why(`photo not on Commons: ${fileName}`);
      continue;
    }
    const meta = info.extmetadata ?? {};
    const licence = stripHtml(meta.LicenseShortName?.value);
    if (!LICENCES.some((re) => re.test(licence))) {
      why(`licence not allowed: ${licence}`);
      continue;
    }
    if (!/^image\/(jpeg|png|webp|tiff)$/.test(info.mime) || info.width < MIN_PHOTO_WIDTH) {
      why(`photo unusable: ${info.mime} ${info.width}px`);
      continue;
    }
    const views = await yearOfViews(page.title);
    if (views < MIN_VIEWS) {
      why(`only ${views.toLocaleString()} views in a year`);
      continue;
    }
    const name = opts.name ?? page.title.replace(/\s*\(.*\)$/, '');
    const aliases = (opts.aliases ?? []).filter((a) => a !== name);
    const id = slug(name);
    const countryId = claim(entity, 'P17')?.id;
    const regionId = claim(entity, 'P131')?.id;
    const country = label(countryId) ?? 'Unknown';
    let region = label(regionId);
    if (region === country) region = null;
    let photoPath;
    try {
      photoPath = resizePhoto(id, info.thumburl ?? info.url);
    } catch (error) {
      why(`photo download failed: ${error.message}`);
      continue;
    }
    if (!photoPath) {
      why('photo not cached (offline)');
      continue;
    }
    landmarks.push({
      id,
      name,
      aliases,
      kind,
      country,
      region,
      lat: Math.round(coord.lat * 1e4) / 1e4,
      lon: Math.round(coord.lon * 1e4) / 1e4,
      elevationM: kind === 'mountain' || kind === 'volcano' ? (elevationOf(entity) ?? opts.elevationM ?? null) : null,
      clue: clueFrom(page.extract, [name, ...aliases, page.title]),
      source: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
      views,
      photo: {
        // upload.mjs swaps this for the Apex bucket once the photo is uploaded.
        url: info.thumburl ?? info.url,
        page: info.descriptionurl,
        author: stripHtml(meta.Artist?.value).slice(0, 120) || 'Unknown',
        licence,
      },
    });
  }

  // Keep photo URLs that upload.mjs already moved to the bucket.
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
  if (old) {
    const hosted = new Map(old.landmarks.map((l) => [l.id, l.photo.url]));
    for (const l of landmarks) {
      const url = hosted.get(l.id);
      if (url && !url.includes('wikimedia.org')) l.photo.url = url;
    }
  }

  // The fixed order of days: kept as it was through the frozen window, extended three years out.
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const start = old?.schedule?.start ?? CUTOVER;
  const schedule = extendSchedule(landmarks, old?.schedule, dayNumber(today) - dayNumber(start), 3 * 365);

  // One pass per line keeps the diff readable when the schedule changes.
  const json = JSON.stringify({ built: today, landmarks, schedule: '__SCHEDULE__' }, null, 2).replace(
    '"__SCHEDULE__"',
    `{\n    "start": "${schedule.start}",\n    "passes": [\n${schedule.passes.map((p) => `      ${JSON.stringify(p)}`).join(',\n')}\n    ]\n  }`,
  );
  writeFileSync(OUT, json + '\n');

  // Every photo's author and licence in one page, like docs/hero-credits.md.
  const rows = [...landmarks]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((l) => `| ${l.name} | ${l.photo.author.replace(/\|/g, '/')} | ${l.photo.licence} | [source](${l.photo.page}) |`);
  writeFileSync(
    join(ROOT, 'docs', 'summit-credits.md'),
    [
      '# Summit photo credits',
      '',
      'Landmark photos in the Summit daily game come from Wikimedia Commons under the licences below. Generated by `scripts/summit/build.mjs`; do not edit by hand.',
      '',
      '| Landmark | Author | Licence | Source |',
      '| --- | --- | --- | --- |',
      ...rows,
      '',
    ].join('\n'),
  );
  console.log(`${landmarks.length} landmarks written to data/landmarks.json`);
  if (problems.length) {
    console.log(`\n${problems.length} left out:`);
    for (const p of problems) console.log(`  - ${p}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
