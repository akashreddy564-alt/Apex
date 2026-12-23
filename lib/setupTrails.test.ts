import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { featuresOf, pickSetupTrails, type SetupCandidate, type SetupFeature } from './setupTrails.ts';

const trail = (id: string, feature: SetupFeature | null, km: number, awayKm: number, wellKnown = false): SetupCandidate => ({
  id, name: id, feature, km, awayM: awayKm * 1000, wellKnown,
});
const ids = (choice: { picks: SetupCandidate[] }) => choice.picks.map((p) => p.id);

describe('featuresOf', () => {
  it('turns answers into things to look for; a bit of everything is nothing in particular', () => {
    assert.deepEqual(featuresOf(['Lakes', 'Summits']), ['lake', 'summit']);
    assert.deepEqual(featuresOf(['A bit of everything']), []);
  });
});

describe('pickSetupTrails', () => {
  it('nearest first among trails that fit both answers', () => {
    const choice = pickSetupTrails([trail('far', 'lake', 5, 40), trail('near', 'lake', 4, 5), trail('mid', 'lake', 6, 20), trail('last', 'lake', 3, 60)], ['lake'], 'short');
    assert.deepEqual(ids(choice), ['near', 'mid', 'far']);
    assert.equal(choice.fits, true);
  });

  it('takes turns, so both things asked for show', () => {
    const choice = pickSetupTrails([trail('l1', 'lake', 4, 1), trail('l2', 'lake', 4, 2), trail('l3', 'lake', 4, 3), trail('w1', 'waterfall', 4, 30)], ['lake', 'waterfall'], 'short');
    assert.deepEqual(ids(choice), ['l1', 'w1', 'l2']);
  });

  it('puts the right kind at the wrong length after the ones that fit, and says they don’t all fit', () => {
    const choice = pickSetupTrails([trail('long', 'summit', 20, 1), trail('fits', 'summit', 6, 30)], ['summit'], 'short');
    assert.deepEqual(ids(choice), ['fits', 'long']);
    assert.equal(choice.fits, false);
  });

  it('fills up with anything near when there’s none of it around (Dallas has no summits)', () => {
    const choice = pickSetupTrails([trail('a', null, 4, 3), trail('b', null, 9, 2)], ['summit'], 'short');
    assert.deepEqual(ids(choice), ['b', 'a']);
    assert.equal(choice.fits, false);
  });

  it('a well-known trail wins over one a little closer', () => {
    assert.deepEqual(ids(pickSetupTrails([trail('plain', null, 4, 10), trail('famous', null, 4, 20, true)], [], null)), ['famous', 'plain']);
  });

  it('a real hike an hour away beats a lap of the city pond', () => {
    const choice = pickSetupTrails([trail('pond', 'lake', 1.4, 3, true), trail('alpine', 'lake', 5, 85, true)], ['lake'], 'short');
    assert.deepEqual(ids(choice), ['alpine', 'pond']);
  });

  it('named for a waterfall beats only passing near one', () => {
    const choice = pickSetupTrails([trail('Golf Course Trail', 'waterfall', 4, 5), trail('Coal Creek Falls Trail', 'waterfall', 4, 20)], ['waterfall'], 'short');
    assert.deepEqual(ids(choice), ['Coal Creek Falls Trail', 'Golf Course Trail']);
  });

  it('no repeats, nothing under a kilometre, and nothing from nothing', () => {
    assert.deepEqual(ids(pickSetupTrails([trail('a', 'lake', 4, 1), trail('a', 'summit', 4, 1), trail('tiny', 'lake', 0.4, 1)], ['lake', 'summit'], null)), ['a']);
    assert.deepEqual(pickSetupTrails([], ['lake'], 'short'), { picks: [], fits: false });
  });
});
