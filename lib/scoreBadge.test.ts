import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { scoreBadgeContent } from './scoreBadge.ts';

describe('scoreBadgeContent', () => {
  it('shows a two-decimal score with its bucket word', () => {
    assert.deepEqual(scoreBadgeContent('disliked', 3.14), { value: '3.14', label: 'Nope', tone: 'disliked' });
    assert.equal(scoreBadgeContent('fine', 6).value, '6.00');
  });
});
