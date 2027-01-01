import assert from 'node:assert/strict';
import { test } from 'node:test';

import { displayNameProblem, initials, MIN_AGE, oldEnough, safeNext, suggestUsername, termsCurrent, TERMS_VERSION, usernameProblem } from '../site/lib/account.ts';
import { EFFORTS, type Found, type Outing } from '../site/lib/club.ts';
import { comingBack, countOnce, viaOf } from '../site/lib/countRules.ts';
import { address, modeOf, same, textOf, wantsOf } from '../site/lib/finder.ts';
import { saveAll, type Row, type Saved } from '../site/lib/import/send.ts';
import { EFFORT_WORDS, factsLine, missingWords, outingText, tellAgain, offDescription, tellFelt, wantsLine, whyWords } from '../site/lib/words.ts';
import * as age from './age.ts';
import * as legal from './legal.ts';
import { difficultyRating } from './trailDifficulty.ts';
import * as username from './username.ts';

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

test('counting steps: the kind of page only, and once a day', () => {
  assert.deepEqual(['/clubs/join', '/clubs/a-club/outings/x', '/clubs/a-club', '/clubs/a-club/people', '/clubs/new', '/clubs', '/sign-in'].map(viaOf), ['invite', 'outing', 'club', 'club', 'other', 'other', 'other']);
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

test('a search survives its address, and junk in an address is dropped', () => {
  const w = { levels: ['1', '0'], min_m: 4820, max_m: 9648, paces: ['social' as const], avoid: ['crossings' as const] };
  const back = wantsOf(Object.fromEntries(new URLSearchParams(address(w, 'rested', ' ridge '))));
  assert.ok(same(w, back));
  assert.equal(address(w, 'rested', ' ridge '), 'effort=0,1&min=4820&max=9648&pace=social&avoid=crossings&sort=rested&q=ridge');
  assert.deepEqual(wantsOf({ effort: '9,x', min: '-4', max: 'lots', pace: 'sprint', avoid: 'bears', near: '38,-78' }), {});
  assert.equal(modeOf({ sort: 'constructor' }), 'best');
  assert.equal(textOf({ q: 'x'.repeat(90) }).length, 60);
});

test('effort has one set of names in the app and on the website', () => {
  assert.deepEqual([...EFFORTS], [...EFFORT_WORDS]);
  // 250 ft of climb over more and more miles: one from the middle of each band.
  assert.deepEqual([...EFFORTS], [1, 15, 40, 60, 200].map((k) => difficultyRating(1.609344 * k, 76.2)?.label));
});

test('reasons say only what is so', () => {
  const r = { why: ['distance', 'pace', 'level', 'place', 'again', 'mine'], lovers: 0, led: 2, again: null, away_m: null, level: null, pace: 'social' } as unknown as Found;
  assert.deepEqual(whyWords(r, { min_m: 6437, max_m: 9656 }, 'mi'), ['Matches your 4–6 mi range', 'Social pace, as you asked', 'You said you’d do it again']);
  assert.equal(missingWords(['pace', 'climb']), 'Nobody has added the pace or the climb yet');
  assert.equal(wantsLine({}, 'mi'), 'Every route');
  assert.equal(factsLine({ distance_m: 7242, gain_m: null, shape: 'loop' }, 'mi'), '4.5 mi, climb not known, loop');
});

test('a told figure never says more than was published', () => {
  assert.equal(tellAgain(null), null);
  assert.equal(tellAgain({ n: 19, counts: { yes: 14, maybe: 5 } }), '14 of 19 would do it again, 5 said maybe');
  assert.equal(tellAgain({ n: 9, most: 'yes' }), 'Almost everyone who answered (9) would do it again');
  assert.equal(tellAgain({ n: 5, mixed: true }), 'Mixed answers from 5 people');
  assert.ok(!tellFelt({ n: 8, counts: { right: 6 }, others: 2 })!.includes('harder'));
});

test('a leader is asked to look again only when half or more disagreed one way', () => {
  for (const calm of [null, { n: 9, most: 'right' }, { n: 6, mixed: true }, { n: 9, counts: { right: 5, harder: 4 } }, { n: 8, counts: { right: 6 }, others: 2 }]) assert.equal(offDescription(calm), null);
  assert.match(offDescription({ n: 8, counts: { harder: 4, right: 4 } })!, /harder than described.*Nothing changes unless you change it/);
  assert.match(offDescription({ n: 7, most: 'easier' })!, /easier than described/);
});

test('a pasted summary carries the warning, the signup and a members-only link', () => {
  const o = { title: 'Wednesday walk', hike_on: '2027-01-06', route_name: 'Short loop', area: 'Park', distance_m: 7242, gain_m: 152.4, shape: 'loop', pace: 'social', level: 1, terrain: ['rocky'], warnings: 'Icy steps', note: '', signup_url: 'https://club.example/w' } as unknown as Outing;
  const text = outingText(o, 'mi', 'https://hikeapex.com/clubs/a/outings/b');
  for (const has of ['Wednesday, January 6', '4.5 mi, 500 ft of climb, loop', 'Estimated effort: Moderate', 'Heads up: Icy steps', 'https://club.example/w', '(members only)']) assert.ok(text.includes(has), has);
});

test('an import cut off partway keeps what is in, and sends in fifties', async () => {
  const sizes: number[] = [];
  const answered = new Set<string>();
  const rows = Array.from({ length: 130 }, (_, i) => ({ fingerprint: `k${i}` }) as Row);
  const send = async (part: Row[]) => {
    if (sizes.length === 2) return { ok: false as const, message: 'Cut off.' };
    sizes.push(part.length);
    return { ok: true as const, data: part.map((r): Saved => ({ fingerprint: r.fingerprint, status: 'added', id: r.fingerprint, like: null })) };
  };
  assert.equal(await saveAll(send, rows, (got) => got.forEach((g) => answered.add(g.fingerprint)), () => false), 'Cut off.');
  assert.deepEqual([sizes, answered.size], [[50, 50], 100]);
  assert.equal(await saveAll(send, rows, () => assert.fail('stopped'), () => true), null);
});
