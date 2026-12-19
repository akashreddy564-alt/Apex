import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { anyChipSet, carryChips, chipFilters, chipOn, chipRadiusM, NO_CHIPS, toggleChip } from './searchChips.ts';

describe('search chips', () => {
  it('one feature at a time, and tapping again clears it', () => {
    const falls = toggleChip('waterfall', {}, NO_CHIPS);
    assert.equal(chipOn('waterfall', {}, falls), true);
    const summits = toggleChip('summit', {}, falls);
    assert.equal(chipOn('waterfall', {}, summits), false);
    assert.deepEqual(chipFilters(summits), { feature: 'summit' });
    assert.deepEqual(toggleChip('summit', {}, summits), NO_CHIPS);
    assert.deepEqual(chipFilters(toggleChip('lake', {}, summits)), { feature: 'lake' });
  });
  it('Easier and Harder take turns; Loop and a distance go with them', () => {
    const easier = toggleChip('easier', {}, toggleChip('summit', {}, NO_CHIPS));
    const harder = toggleChip('harder', {}, easier);
    assert.equal(chipOn('easier', {}, harder), false);
    const chips = toggleChip('inTown', {}, toggleChip('loop', {}, harder));
    assert.deepEqual(chips, { feature: 'summit', effort: 'harder', shape: 'loop', within: 5, closest: false });
    assert.deepEqual(chipFilters(chips), { feature: 'summit', effort: 'harder', shape: 'loop' });
  });
  it('one distance at a time, in metres for the search', () => {
    const ten = toggleChip('within10', {}, toggleChip('inTown', {}, NO_CHIPS));
    assert.equal(chipOn('inTown', {}, ten), false);
    assert.equal(chipOn('within10', {}, ten), true);
    assert.equal(chipRadiusM(ten), 16093);
    assert.equal(chipRadiusM(toggleChip('within25', {}, ten)), 40234);
    assert.equal(chipRadiusM(toggleChip('within10', {}, ten)), null);
  });
  it('Closest sorts and filters nothing', () => {
    const closest = toggleChip('closest', {}, NO_CHIPS);
    assert.equal(chipOn('closest', {}, closest), true);
    assert.equal(anyChipSet(closest), false);
    assert.deepEqual(chipFilters(closest), {});
  });
  it('a chip the text set is on, and can be cleared or replaced', () => {
    const asked = { feature: 'waterfall', effort: 'easier', shape: 'loop' } as const;
    assert.equal(chipOn('waterfall', asked, NO_CHIPS), true);
    assert.equal(chipOn('easier', asked, NO_CHIPS), true);
    assert.equal(chipOn('loop', asked, NO_CHIPS), true);
    const off = toggleChip('waterfall', asked, NO_CHIPS);
    assert.equal(chipOn('waterfall', asked, off), false);
    // Present but undefined, so it wins over the typed word.
    assert.equal('feature' in chipFilters(off), true);
    assert.equal(chipFilters(off).feature, undefined);
    assert.equal('effort' in chipFilters(off), false);
    assert.deepEqual(chipFilters(toggleChip('summit', asked, NO_CHIPS)), { feature: 'summit' });
    assert.equal(chipOn('easier', asked, toggleChip('easier', asked, NO_CHIPS)), false);
    const noLoop = toggleChip('loop', asked, NO_CHIPS);
    assert.equal('shape' in chipFilters(noLoop), true);
    assert.equal(chipFilters(noLoop).shape, undefined);
  });
  it('knows a set chip from a cleared one', () => {
    assert.equal(anyChipSet(NO_CHIPS), false);
    assert.equal(anyChipSet({ ...NO_CHIPS, feature: 'none', effort: 'none', shape: 'none' }), false);
    assert.equal(anyChipSet({ ...NO_CHIPS, effort: 'harder' }), true);
    assert.equal(anyChipSet({ ...NO_CHIPS, shape: 'loop' }), true);
    assert.equal(anyChipSet({ ...NO_CHIPS, within: 25 }), true);
  });
  it('keeps what the chips show for another place', () => {
    assert.deepEqual(
      carryChips({ feature: 'waterfall' }, { ...NO_CHIPS, within: 10, closest: true }),
      { feature: 'waterfall', effort: null, shape: null, within: 10, closest: true },
    );
    // Every filter but out and back has a chip now, so each one carries.
    assert.deepEqual(
      carryChips({ feature: 'lake', effort: 'harder', shape: 'loop' }, NO_CHIPS),
      { feature: 'lake', effort: 'harder', shape: 'loop', within: null, closest: false },
    );
    // Out and back has no chip, so nothing on screen would say it is still on.
    assert.deepEqual(carryChips({ shape: 'out-and-back' }, NO_CHIPS), NO_CHIPS);
    assert.deepEqual(carryChips({ feature: 'waterfall' }, { ...NO_CHIPS, feature: 'none' }), NO_CHIPS);
  });
});
