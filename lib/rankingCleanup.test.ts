import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unloggedRankedTrails } from './rankingCleanup.ts';

describe('ranking cleanup', () => {
  it('finds ranked trails with no hike left', () => {
    const rankings = [{ trail_id: 'indian-seats' }, { trail_id: 'angels' }, { trail_id: 'angels' }];
    assert.deepEqual(unloggedRankedTrails(rankings, [{ trail_id: 'angels' }]), ['indian-seats']);
  });
  it('keeps a trail while any hike of it remains', () => {
    assert.deepEqual(unloggedRankedTrails([{ trail_id: 'a' }], [{ trail_id: 'a' }, { trail_id: 'a' }]), []);
  });
  it('drops everything once no hikes remain', () => {
    assert.deepEqual(unloggedRankedTrails([{ trail_id: 'a' }, { trail_id: 'b' }], []), ['a', 'b']);
  });
});
