import assert from 'node:assert/strict';
import { test } from 'node:test';

import { currentPlace } from './repeatHike.ts';

const row = (trail_id: string, score: number, hike_type = 'hike') => ({ trail_id, score, hike_type, position: 'a0' });
const list = [row('c', 7.1), row('a', 9.6), row('d', 5), row('b', 8.4), row('run', 9.9, 'run')];
const nameOf = (id: string) => ({ a: 'Alta', b: 'Baker', c: 'Cedar', d: 'Dome' })[id];

test('says where the trail sits, with its neighbours, best first', () => {
  const place = currentPlace(list, 'b', nameOf)!;
  assert.equal(place.rank, 2);
  assert.equal(place.total, 4);
  assert.deepEqual(place.rows.map((r) => `${r.rank} ${r.name}`), ['1 Alta', '2 Baker', '3 Cedar']);
});

test('top and bottom of the list have one neighbour', () => {
  assert.deepEqual(currentPlace(list, 'a', nameOf)!.rows.map((r) => r.rank), [1, 2]);
  assert.deepEqual(currentPlace(list, 'd', nameOf)!.rows.map((r) => r.rank), [3, 4]);
});

test('no ranking means no place, and unnamed neighbours are left out', () => {
  assert.equal(currentPlace(list, 'new', nameOf), null);
  const place = currentPlace(list, 'b', (id) => (id === 'b' ? 'Baker' : undefined))!;
  assert.deepEqual(place.rows.map((r) => r.rank), [2]);
  assert.equal(place.total, 4);
});
