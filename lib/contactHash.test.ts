import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { batches, callingCodeFor, contactKeys, normalizeEmail, phoneVariants } from './contactHash.ts';

const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

describe('contact hashing (055)', () => {
  it('normalizes emails the way the server does', () => {
    assert.equal(normalizeEmail('  Maya.Chen@Example.COM '), 'maya.chen@example.com');
    assert.equal(normalizeEmail('not an email'), null);
    assert.equal(normalizeEmail('a@b'), null);
    assert.equal(normalizeEmail(null), null);
    // Same hex as encode(sha256(convert_to(lower(btrim(email)),'UTF8')),'hex').
    assert.equal(
      sha(normalizeEmail(' A@B.com ')!),
      'fb98d44ad7501a959f3f4f4a3f004fe2d9e581ea6207e218c4b02c08a4d75adf',
    );
  });

  it('reads the region from the locale', () => {
    assert.equal(callingCodeFor('en-US'), '1');
    assert.equal(callingCodeFor('en_GB'), '44');
    assert.equal(callingCodeFor('hi-IN'), '91');
    assert.equal(callingCodeFor('en'), null);
    assert.equal(callingCodeFor('en-ZZ'), null);
  });

  it('turns a saved number into E.164 digits', () => {
    assert.deepEqual(phoneVariants('(415) 555-0123', '1'), ['14155550123']);
    assert.deepEqual(phoneVariants('+1 415-555-0123', '91'), ['14155550123']);
    assert.deepEqual(phoneVariants('0044 20 7946 0958', '1'), ['442079460958']);
    assert.deepEqual(phoneVariants('020 7946 0958', '44'), ['442079460958']);
    assert.deepEqual(phoneVariants('98765 43210', '91'), ['919876543210']);
    // Already has its code but no "+": both readings.
    assert.deepEqual(phoneVariants('14155550123', '1'), ['114155550123', '14155550123']);
    // No region: only numbers that could already be international.
    assert.deepEqual(phoneVariants('415 555 0123', null), []);
    assert.deepEqual(phoneVariants('911', '1'), []);
    assert.deepEqual(phoneVariants('', '1'), []);
  });

  it('collects each email and number once', () => {
    const keys = contactKeys(
      [
        { emails: [{ address: 'Maya@x.com' }, { address: 'maya@x.com ' }], phones: [{ number: '415-555-0123' }] },
        { emails: null, phones: [{ number: '+1 (415) 555 0123' }, { number: null }] },
        {},
      ],
      '1',
    );
    assert.deepEqual(keys, ['maya@x.com', '14155550123']);
  });

  it('splits into the server’s batches', () => {
    const items = Array.from({ length: 4500 }, (_, i) => i);
    assert.deepEqual(batches(items).map((b) => b.length), [2000, 2000, 500]);
    assert.deepEqual(batches(items, 2000, 3000).map((b) => b.length), [2000, 1000]);
    assert.deepEqual(batches([]), []);
  });
});
