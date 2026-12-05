import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { contrastRatio } from './contrast.ts';
import { schoolColors, schoolInk } from './schoolColors.ts';

describe('schoolColors', () => {
  it('knows Georgia Tech by name, any case', () => {
    assert.deepEqual(schoolColors(' Georgia Tech '), { primary: '#003057', secondary: '#B3A369' });
  });
  it('returns null for an unknown org', () => assert.equal(schoolColors('Acme Corp'), null));
});

describe('schoolInk', () => {
  const gt = schoolColors('Georgia Tech');
  it('sets words in navy on light paper, gold on the seal', () => {
    assert.deepEqual(schoolInk(gt, '#F5F1E8', '#A84B1C'), { text: '#003057', mark: '#B3A369' });
  });
  it('swaps to gold on dark, where navy would not read', () => {
    assert.deepEqual(schoolInk(gt, '#0C0E0D', '#EDE6D6'), { text: '#B3A369', mark: '#003057' });
  });
  it('always picks readable words', () => {
    for (const bg of ['#F5F1E8', '#FFFFFF', '#0C0E0D', '#161917']) {
      for (const name of ['Georgia Tech', 'University of Georgia']) {
        const ink = schoolInk(schoolColors(name), bg, bg === '#0C0E0D' || bg === '#161917' ? '#F4F1EA' : '#1C211E');
        assert.ok(contrastRatio(ink.text, bg) >= 4.5, `${name} on ${bg}`);
      }
    }
  });
  it('falls back for unknown orgs', () => assert.deepEqual(schoolInk(null, '#FFFFFF', '#A84B1C'), { text: '#A84B1C', mark: '#A84B1C' }));
});
