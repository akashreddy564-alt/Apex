import assert from 'node:assert/strict';
import { test } from 'node:test';

import { byNameFirst, pickerSuggestions } from './pickerSuggestions.ts';

const trails = ['a', 'b', 'c'].map((id) => ({ id }));
const log = (trail_id: string, created_at: string) => ({ trail_id, created_at });

test('offers each trail once, last hiked first', () => {
  const logs = [log('a', '2026-01-01'), log('b', '2026-03-01'), log('a', '2026-04-01')];
  assert.deepEqual(pickerSuggestions(logs, trails).map((t) => t.id), ['a', 'b']);
});

test('skips trails that aren’t on this phone and stops at the limit', () => {
  const logs = [log('gone', '2026-05-01'), log('a', '2026-04-01'), log('b', '2026-03-01'), log('c', '2026-02-01')];
  assert.deepEqual(pickerSuggestions(logs, trails, 2).map((t) => t.id), ['a', 'b']);
});

test('names that start with the search come first, place-only matches last', () => {
  const found = ['Emerald Lake', 'Blood Mountain', 'Mount Si', 'Mount Rainier'].map((name) => ({ name }));
  assert.deepEqual(byNameFirst(found, 'Mount ').map((t) => t.name), ['Mount Si', 'Mount Rainier', 'Blood Mountain', 'Emerald Lake']);
});
