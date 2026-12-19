import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { spellMount } from './mountWords.ts';

/** Also checked against the database's version, in scripts/search/local_checks.sql. */
const EXAMPLES = JSON.parse(
  readFileSync(new URL('../scripts/search/fixtures/mountWords.json', import.meta.url), 'utf8'),
) as [typed: string, spelled: string][];

describe('spellMount', () => {
  for (const [typed, spelled] of EXAMPLES) {
    it(`"${typed}"`, () => assert.equal(spellMount(typed).toLowerCase(), spelled));
  }
  it('leaves the other words as they were typed', () => {
    assert.equal(spellMount('Mt. Daniel'), 'mount Daniel');
    assert.equal(spellMount('Mahogany Mtn Trail'), 'Mahogany mountain Trail');
  });
});
