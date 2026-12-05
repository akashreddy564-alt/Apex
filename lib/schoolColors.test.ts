import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { contrastRatio } from './contrast.ts';
import { schoolColors, schoolInk } from './schoolColors.ts';

describe('schoolColors', () => {
  it('knows Georgia Tech by name, any case', () => {
    assert.deepEqual(schoolColors(' Georgia Tech '), { primary: '#B39051', secondary: '#051E39' });
  });
  it('returns null for an unknown org', () => assert.equal(schoolColors('Acme Corp'), null));
});

describe('schoolInk', () => {
  const gt = schoolColors('Georgia Tech');
  it('sets words in navy on light paper (gold would not read), gold on the seal', () => {
    assert.deepEqual(schoolInk(gt, '#F5F1E8', '#94552A'), { text: '#051E39', mark: '#B39051' });
  });
  it('leads with gold on dark', () => {
    assert.deepEqual(schoolInk(gt, '#0C0E0D', '#EDE6D6'), { text: '#B39051', mark: '#051E39' });
  });
  it('always picks readable words', () => {
    for (const bg of ['#F5F1E8', '#FFFFFF', '#0C0E0D', '#161917']) {
      for (const name of ['Georgia Tech', 'University of Georgia']) {
        const ink = schoolInk(schoolColors(name), bg, bg === '#0C0E0D' || bg === '#161917' ? '#F4F1EA' : '#1C211E');
        assert.ok(contrastRatio(ink.text, bg) >= 4.5, `${name} on ${bg}`);
      }
    }
  });
  it('falls back for unknown orgs', () => assert.deepEqual(schoolInk(null, '#FFFFFF', '#94552A'), { text: '#94552A', mark: '#94552A' }));
});
