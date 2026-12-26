import assert from 'node:assert/strict';
import { test } from 'node:test';

import { displayNameProblem, initials, MIN_AGE, oldEnough, safeNext, suggestUsername, termsCurrent, TERMS_VERSION, usernameProblem } from '../site/lib/account.ts';
import { amount, whoCame } from '../site/lib/outingRules.ts';
import { comingBack, countOnce, viaOf } from '../site/lib/countRules.ts';
import { fromShare, slugFrom, toShare } from '../site/lib/clubRules.ts';
import type { FoundHike } from '../site/lib/import/hikes.ts';
import { isSure, matchAll, saveAll, steady, type Match, type Saved } from '../site/lib/import/send.ts';
import * as age from './age.ts';
import * as legal from './legal.ts';
import * as username from './username.ts';

const now = async () => {};
const hikes = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}`, name: `Hike ${i}`, line: [] }) as unknown as FoundHike);

test('signing in only ever leads to a page of this site', () => {
  for (const bad of ['//evil.test', '/.//evil.test', '/x/..//evil.test', '/./sign-in', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '/a\nb', '', null, '/sign-in?next=/x']) assert.equal(safeNext(bad), '/dashboard', String(bad));
  for (const good of ['/clubs/a-b', '/join/ABC?x=1#y']) assert.equal(safeNext(good), good);
});

test('a web account follows the app’s rules', () => {
  assert.equal(TERMS_VERSION, legal.TERMS_VERSION);
  const agreed = (terms_version: string | null) => termsCurrent({ terms_accepted_at: '2026-12-01T00:00:00Z', terms_version });
  assert.equal(agreed(TERMS_VERSION), true);
  assert.equal(agreed('2999-01-01'), true); // a newer app got there first
  assert.equal(agreed('2026-11-24'), false);
  assert.equal(agreed(null), false);
  assert.equal(termsCurrent({ terms_accepted_at: null, terms_version: TERMS_VERSION }), false);
  assert.equal(termsCurrent(null), false);
  assert.equal(MIN_AGE, age.MIN_AGE);
  for (const y of [1900, 1980, 2012, 2013, 2014, 2026]) assert.equal(oldEnough(y, 2026), age.oldEnough(y, 2026), String(y));
  for (const n of ['ab', 'abc', '@Trail_Goat', 'a'.repeat(21), 'no spaces', 'émile']) assert.equal(usernameProblem(n) === null, username.usernameProblem(n) === null, n);
  assert.equal(usernameProblem(suggestUsername('Zoë  van der Berg-Oostendorp')), null);
  assert.equal(suggestUsername('李'), '');
  assert.equal(initials('Ana María López'), 'AL');
  assert.ok(displayNameProblem('  '));
});

test('sharing choices survive a round trip, and nothing shared means nothing', () => {
  assert.deepEqual(toShare({ how: 'off', past: false, imports: true, delay: 24 }), { hikes: false, named: false, trails: false, imports: false, since: 'now', delay_hours: 24 });
  assert.equal(toShare({ how: 'quiet', past: true, imports: true, delay: 0 }).trails, false);
  assert.deepEqual(fromShare(null), { how: 'off', past: false, imports: false, delay: 24 });
});

test('typed distances, and who came', () => {
  assert.deepEqual(['8.5', '8,5', '1,200', '1,234.5', ' ', '12'].map(amount), [8.5, 8.5, 1200, 1234.5, null, 12]);
  for (const bad of ['eight', '-3', '1.2.3', '8 mi']) assert.ok(Number.isNaN(amount(bad)), bad);
  assert.equal(whoCame([], 3), '');
  assert.equal(whoCame(['Bo'], 1), 'Bo');
  assert.equal(whoCame(['Bo', 'Cam', 'Dee', 'Eli'], 4), 'Bo, Cam, Dee and Eli');
  assert.equal(whoCame(['Bo', 'Cam'], 3), 'Bo, Cam and 1 other');
  assert.equal(whoCame(['Bo', 'Cam', 'Dee', 'Eli', 'Fern'], 7), 'Bo, Cam, Dee and 4 others');
});

test('counting steps: the kind of page only, and once a day', () => {
  assert.deepEqual(['/join/ABCDEFGH23', '/outing/ABCDEFGH23', '/clubs/a-club', '/clubs/a-club/manage', '/clubs/create', '/clubs', '/sign-in'].map(viaOf), ['invite', 'outing', 'club', 'other', 'other', 'other', 'other']);
  const one = countOnce(null, '2026-12-26', 'opened', 'invite');
  assert.equal(one, '{"day":"2026-12-26","seen":["opened/invite"]}');
  assert.equal(countOnce(one, '2026-12-26', 'opened', 'invite'), null);
  assert.ok(countOnce(one, '2026-12-26', 'opened', 'club'));
  assert.equal(countOnce(one, '2026-12-27', 'opened', 'invite'), '{"day":"2026-12-27","seen":["opened/invite"]}');
  for (const junk of ['', '{', 'null', '[]', '{"day":"2026-12-26","seen":5}']) assert.ok(countOnce(junk, '2026-12-26', 'joined', 'club'), junk);
});

test('coming back counts once at a week and once at a month', () => {
  const joined = '{"day":"2027-01-01"}';
  assert.equal(comingBack(null, '2027-01-08'), null);
  assert.equal(comingBack('{', '2027-01-08'), null);
  assert.equal(comingBack(joined, '2027-01-07'), null);
  const week = comingBack(joined, '2027-01-08');
  assert.deepEqual(week?.due, ['back_7']);
  assert.equal(comingBack(week!.keep, '2027-01-20'), null);
  assert.deepEqual(comingBack(week!.keep, '2027-01-31')?.due, ['back_30']);
  assert.deepEqual(comingBack(joined, '2027-03-01')?.due, ['back_7', 'back_30']);
});

test('club addresses', () => {
  assert.equal(slugFrom('Königssee & Blue Ridge Club'), 'konigssee-blue-ridge-club');
  assert.ok(slugFrom('x'.repeat(39) + ' yy').length <= 40);
  assert.equal(slugFrom('李'), '');
});

test('tries again for a lost connection, not for a no', async () => {
  let n = 0;
  assert.equal(await steady(async () => { if (++n < 3) throw new Error('offline'); return 'ok'; }, now), 'ok');
  n = 0;
  await assert.rejects(steady(async () => { n++; throw Object.assign(new Error('no'), { code: 'P0001' }); }, now));
  assert.equal(n, 1);
});

test('an import cut off partway reports what is in, and sends in fifties', async () => {
  const sizes: number[] = [];
  const answered: string[] = [];
  const call = async (_: string, args: Record<string, unknown>) => {
    const part = args.p_hikes as { key: string }[];
    if (sizes.length === 2) throw Object.assign(new Error('no'), { code: 'P0001' });
    sizes.push(part.length);
    return part.map((h) => ({ key: h.key, status: 'added' as Saved })) as never;
  };
  const all = hikes(130).map((hike) => ({ hike, trail: null }));
  await assert.rejects(saveAll(call, 'b', 'strava', all, (a) => answered.push(...a.map((x) => x.key)), () => false));
  assert.deepEqual(sizes, [50, 50]);
  assert.equal(new Set(answered).size, 100);
});

test('a batch that finds no trails does not stop the rest', async () => {
  let n = 0;
  const seen: number[] = [];
  const missed = await matchAll(async () => { if (n++ === 0) throw Object.assign(new Error('x'), { code: 'P0001' }); return [] as never; }, hikes(60), (_, done) => seen.push(done), () => false);
  assert.equal(missed, 25);
  assert.deepEqual(seen, [25, 50, 60]);
  assert.equal(isSure({ along: 0.8, covered: 0.4 } as Match), false);
});
