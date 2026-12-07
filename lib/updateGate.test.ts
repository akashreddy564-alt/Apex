import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { needsUpdate } from './updateGate.ts';

describe('update gate', () => {
  it('blocks builds below the minimum', () => {
    assert.equal(needsUpdate('14', 15), true);
    assert.equal(needsUpdate('15', 15), false);
    assert.equal(needsUpdate('16', 15), false);
  });
  it('never blocks when the minimum is unset or zero', () => {
    assert.equal(needsUpdate('3', 0), false);
    assert.equal(needsUpdate('3', null), false);
    assert.equal(needsUpdate('3', undefined), false);
  });
  it('never blocks when the build number is unreadable', () => {
    assert.equal(needsUpdate(null, 15), false);
    assert.equal(needsUpdate('', 15), false);
    assert.equal(needsUpdate('abc', 15), false);
  });
});
