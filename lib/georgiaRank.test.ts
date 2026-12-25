import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { GEORGIA, HIKE } from '../site/lib/georgia.ts';
import { answer, decodeList, encodeList, pair, progress, startDuel, TOP } from '../site/lib/georgiaRank.ts';
import { GEORGIA_IDS, parseGeorgiaList } from './georgiaList.ts';

/** Plays every question honestly against a true order. */
function play(hikes: string[], truth: string[]) {
  let d = startDuel(hikes);
  let last = -1;
  for (let i = 0; i < 200; i++) {
    const p = pair(d);
    if (!p) return d;
    assert.notEqual(p.challenger, p.opponent);
    const now = progress(d);
    assert.ok(now >= last - 1e-9 && now < 1, 'the bar never goes back or finishes early');
    last = now;
    d = answer(d, truth.indexOf(p.challenger) < truth.indexOf(p.opponent) ? 'new' : 'old');
  }
  throw new Error('never finished');
}

test('honest answers give the true top five, whatever order they were ticked in', () => {
  const all = GEORGIA.map((h) => h.slug);
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 2; n <= 16; n++) {
    for (let run = 0; run < 40; run++) {
      const truth = [...all].sort(() => rand() - 0.5).slice(0, n);
      const d = play([...truth].sort(() => rand() - 0.5), truth);
      assert.deepEqual(d.ranked, truth.slice(0, TOP));
      assert.deepEqual([...d.rest].sort(), truth.slice(TOP).sort());
    }
  }
});

test('questions stay few', () => {
  const all = GEORGIA.map((h) => h.slug);
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mean = (n: number) => {
    let sum = 0;
    for (let i = 0; i < 300; i++) {
      const truth = [...all].sort(() => rand() - 0.5).slice(0, n);
      sum += play([...truth].sort(() => rand() - 0.5), truth).asked;
    }
    return sum / 300;
  };
  assert.ok(mean(6) <= 10, `6 hikes: ${mean(6)}`);
  assert.ok(mean(16) <= 31, `16 hikes: ${mean(16)}`);
});

test('too close goes right behind, and nothing is ever lost', () => {
  const d = answer(startDuel(['blood', 'raven']), 'same');
  assert.deepEqual(d.ranked, ['blood', 'raven']);
  let s = startDuel(GEORGIA.map((h) => h.slug));
  while (pair(s)) s = answer(s, 'same');
  assert.equal(new Set([...s.ranked, ...s.rest]).size, 16);
});

test('a list survives its link, and a bad link is refused', () => {
  const link = encodeList(['blood', 'raven'], ['stone']);
  assert.deepEqual(decodeList(link, HIKE), { ranked: ['blood', 'raven'], rest: ['stone'] });
  assert.equal(decodeList('blood.blood', HIKE), null);
  assert.equal(decodeList('<script>', HIKE), null);
  const t = 'a'.repeat(32);
  assert.deepEqual(parseGeorgiaList(link, t), { ranked: [GEORGIA_IDS.blood, GEORGIA_IDS.raven], rest: [GEORGIA_IDS.stone], token: t });
  assert.equal(parseGeorgiaList('constructor.nope', t), null);
  assert.equal(parseGeorgiaList(undefined, t), null);
  assert.equal(parseGeorgiaList(link, 'x')?.token, null);
});

test('the site, the app and the server agree on the hikes', () => {
  const sql = readFileSync(new URL('../supabase/migrations/061_georgia_ranking.sql', import.meta.url), 'utf8');
  const server = [...sql.matchAll(/\('georgia', '([0-9a-f-]{36})'\)/g)].map((m) => m[1]).sort();
  assert.equal(server.length, 16);
  assert.deepEqual(GEORGIA.map((h) => h.id).sort(), server);
  assert.deepEqual(Object.fromEntries(GEORGIA.map((h) => [h.slug, h.id])), GEORGIA_IDS);
});
