import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { anyChipSet, carryChips, chipFilters, chipOn, NO_CHIPS, toggleChip } from './searchChips.ts';

describe('search chips', () => {
  it('one feature at a time, and tapping again clears it', () => {
    const falls = toggleChip('waterfall', {}, NO_CHIPS);
    assert.equal(chipOn('waterfall', {}, falls), true);
    const summits = toggleChip('summit', {}, falls);
    assert.equal(chipOn('waterfall', {}, summits), false);
    assert.deepEqual(chipFilters(summits), { feature: 'summit' });
    assert.deepEqual(toggleChip('summit', {}, summits), NO_CHIPS);
  });
  it('Easier and In town go with a feature', () => {
    const chips = toggleChip('inTown', {}, toggleChip('easier', {}, toggleChip('summit', {}, NO_CHIPS)));
    assert.deepEqual(chips, { feature: 'summit', effort: 'easier', inTown: true });
    assert.deepEqual(chipFilters(chips), { feature: 'summit', effort: 'easier' });
  });
  it('a chip the text set is on, and can be cleared or replaced', () => {
    const asked = { feature: 'waterfall', effort: 'easier' } as const;
    assert.equal(chipOn('waterfall', asked, NO_CHIPS), true);
    assert.equal(chipOn('easier', asked, NO_CHIPS), true);
    const off = toggleChip('waterfall', asked, NO_CHIPS);
    assert.equal(chipOn('waterfall', asked, off), false);
    // Present but undefined, so it wins over the typed word.
    assert.equal('feature' in chipFilters(off), true);
    assert.equal(chipFilters(off).feature, undefined);
    assert.equal('effort' in chipFilters(off), false);
    assert.deepEqual(chipFilters(toggleChip('summit', asked, NO_CHIPS)), { feature: 'summit' });
    assert.equal(chipOn('easier', asked, toggleChip('easier', asked, NO_CHIPS)), false);
  });
  it('knows a set chip from a cleared one', () => {
    assert.equal(anyChipSet(NO_CHIPS), false);
    assert.equal(anyChipSet({ ...NO_CHIPS, feature: 'none', effort: 'none' }), false);
    assert.equal(anyChipSet({ ...NO_CHIPS, effort: 'easier' }), true);
    assert.equal(anyChipSet({ ...NO_CHIPS, inTown: true }), true);
  });
  it('keeps what the chips show for another place', () => {
    assert.deepEqual(carryChips({ feature: 'waterfall' }, { ...NO_CHIPS, inTown: true }), { feature: 'waterfall', effort: null, inTown: true });
    // Nothing on screen would say these are still on.
    assert.deepEqual(carryChips({ feature: 'lake', effort: 'harder' }, NO_CHIPS), NO_CHIPS);
    assert.deepEqual(carryChips({ feature: 'waterfall' }, { ...NO_CHIPS, feature: 'none' }), NO_CHIPS);
  });
});
