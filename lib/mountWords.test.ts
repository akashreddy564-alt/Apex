import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { spellMount } from './mountWords.ts';

describe('spellMount', () => {
  it('spells out mt and mtn, with or without a period', () => {
    for (const [typed, full] of [
      ['mt si', 'mount si'], ['Mt. Daniel', 'mount Daniel'], ['MT.Si', 'mount Si'], ['Mahogany Mtn Trail', 'Mahogany mountain Trail'],
      ['stone mtn.', 'stone mountain'], ['Granite Mtn. Loop', 'Granite mountain Loop'], ['stone mtn, ga', 'stone mountain, ga'], ['Mt. Évora', 'mount Évora'],
    ]) assert.equal(spellMount(typed!), full);
  });
  it('a last MT stays: it is Montana', () => {
    for (const text of ['Helena, MT', 'hikes in MT', 'helena mt', 'mt', 'MT.']) assert.equal(spellMount(text), text);
  });
  it('leaves other words alone', () => {
    for (const text of ['Mount Si', 'mtb trail', 'Smt 1', 'Kmtn', '']) assert.equal(spellMount(text), text);
  });
});
