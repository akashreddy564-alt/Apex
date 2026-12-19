import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { suggestedSearches } from './searchSuggestions.ts';

const W = 'Waterfalls near me';
const S = 'Summits near me';
const E = 'Easier hikes near me';

describe('suggestedSearches', () => {
  it('leads with waterfalls from March to August', () => {
    for (const m of [3, 4, 5, 6, 7, 8]) assert.deepEqual(suggestedSearches(m), [W, S, E]);
  });
  it('leads with summits in September and October', () => {
    for (const m of [9, 10]) assert.deepEqual(suggestedSearches(m), [S, W, E]);
  });
  it('leads with easier hikes from November to February', () => {
    for (const m of [11, 12, 1, 2]) assert.deepEqual(suggestedSearches(m), [E, W, S]);
  });
  it('returns the listed order for a bad month, without throwing', () => {
    for (const m of [0, 13, -1, 2.5, NaN, Infinity]) assert.deepEqual(suggestedSearches(m), [W, S, E]);
  });
});
