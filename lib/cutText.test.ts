import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cutText } from './cutText.ts';

describe('cutText', () => {
  it('leaves short text alone and cuts long text at the limit', () => {
    assert.equal(cutText('Denver', 6), 'Denver');
    assert.equal(cutText('Denver', 3), 'Den');
    assert.equal(cutText('', 3), '');
  });
  it('drops an emoji that doesn’t fit, rather than keep a part of it', () => {
    for (const emoji of ['🏔', '🏔️', '👍🏽', '👨‍👩‍👧', '🇺🇸', '1️⃣', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', 'é']) {
      const text = `ab${emoji}c`;
      for (let max = 2; max < 2 + emoji.length; max++) assert.equal(cutText(text, max), 'ab', `${emoji} at ${max}`);
      assert.equal(cutText(text, 2 + emoji.length), `ab${emoji}`);
    }
  });
  it('drops half an emoji the field already cut', () => {
    assert.equal(cutText('ab\ud83c', 60), 'ab');
    assert.equal(cutText('ab👨\u200d', 60), 'ab👨');
    assert.equal(cutText('ab\ud83c', 3), 'ab');
  });
  it('keeps the first of two flags', () => {
    assert.equal(cutText('🇺🇸🇨🇦', 6), '🇺🇸');
  });
});
