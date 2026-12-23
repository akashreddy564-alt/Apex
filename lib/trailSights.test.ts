import assert from 'node:assert/strict';
import { it } from 'node:test';

import { trailSights } from './trailSights.ts';

it('merges one waterfall’s parts, keeps at most four, in walking order', () => {
  const rows = [
    { name: 'Lake Serene', kind: 'lake', at_m: 5300 },
    { name: 'Bridal Veil Falls-Mine Cascade', kind: 'waterfall', at_m: 2570 },
    { name: 'Bridal Veil Falls', kind: 'waterfall', at_m: 2730 },
    { name: 'Logjam Falls', kind: 'waterfall', at_m: 5310 },
    { name: 'Far Lake', kind: 'lake', at_m: 9000 },
    { name: 'Top', kind: 'summit', at_m: 6000 },
  ];
  assert.deepEqual(trailSights(rows).map((s) => s.name), ['Bridal Veil Falls', 'Lake Serene', 'Logjam Falls', 'Top']);
});

it('drops anything it can’t read', () => {
  assert.deepEqual(trailSights(null), []);
  assert.deepEqual(trailSights([null, { name: '', kind: 'lake', at_m: 1 }, { name: 'A', kind: 'cave', at_m: 1 }, { name: 'B', kind: 'lake', at_m: null }]), []);
});
