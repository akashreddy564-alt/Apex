import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rate, splitList } from './georgiaImport.ts';

const order = ['a', 'b', 'c', 'd'];

test('loving one fills the better ones, disliking one fills the worse ones', () => {
  assert.deepEqual(rate(order, {}, 'b', 'loved'), { a: 'loved', b: 'loved' });
  assert.deepEqual(rate(order, {}, 'c', 'disliked'), { c: 'disliked', d: 'disliked' });
  assert.deepEqual(rate(order, {}, 'b', 'fine'), { b: 'fine' });
});

test('a rating already given is never changed for you', () => {
  assert.deepEqual(rate(order, { a: 'fine' }, 'c', 'loved'), { a: 'fine', b: 'loved', c: 'loved' });
  assert.deepEqual(rate(order, { a: 'loved' }, 'a', 'fine'), { a: 'fine' });
});

test('ranked hikes stay put, and hikes already logged are not logged twice', () => {
  const split = splitList(
    { ranked: ['a', 'b', 'c'], rest: ['d', 'e', 'f'] },
    { ranked: new Set(['b', 'e']), logged: new Set(['a', 'b', 'd']), known: new Set(['a', 'b', 'd', 'e', 'f']) },
  );
  assert.deepEqual(split, { toRank: ['a'], kept: ['b', 'e'], toLog: ['f'] });
});
