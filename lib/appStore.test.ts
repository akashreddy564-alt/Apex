import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { APP_STORE_URL, shouldAskForReview, withStoreLink } from './appStore.ts';

describe('app store', () => {
  it('waits for the second ranked hike', () => {
    assert.equal(shouldAskForReview(0, '1.0.0', null), false);
    assert.equal(shouldAskForReview(1, '1.0.0', null), false);
    assert.equal(shouldAskForReview(2, '1.0.0', null), true);
    assert.equal(shouldAskForReview(9, '1.0.0', null), true);
  });

  it('asks once per app version', () => {
    assert.equal(shouldAskForReview(5, '1.0.0', '1.0.0'), false);
    assert.equal(shouldAskForReview(5, '1.1.0', '1.0.0'), true);
  });

  it('links to the store by id', () => {
    assert.equal(APP_STORE_URL, 'https://apps.apple.com/app/id6842137776');
    assert.equal(withStoreLink('Hi'), 'Hi\n\nGet Apex: https://apps.apple.com/app/id6842137776');
  });
});
