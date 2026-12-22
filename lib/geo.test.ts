import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keepAltitude, lineStringToEwkt } from './geo.ts';

test('a recorded route goes up without altitude, which the server’s flat column refuses', () => {
  const line = { type: 'LineString' as const, coordinates: [[-84.07, 34.05, 312.4], [-84.071, 34.051, 313]] as [number, number, number][] };
  assert.equal(lineStringToEwkt(line), 'SRID=4326;LINESTRING(-84.07 34.05, -84.071 34.051)');
});

test('the phone keeps its altitudes when the same route comes back flat', () => {
  const mine = { type: 'LineString' as const, coordinates: [[1, 2, 300], [3, 4, 310]] as [number, number, number][] };
  const flat = { type: 'LineString' as const, coordinates: [[1, 2], [3, 4]] as [number, number][] };
  assert.equal(keepAltitude(mine, flat), mine);
});

test('a different route from the server wins', () => {
  const mine = { type: 'LineString' as const, coordinates: [[1, 2, 300], [3, 4, 310]] as [number, number, number][] };
  const other = { type: 'LineString' as const, coordinates: [[1, 2], [3, 4], [5, 6]] as [number, number][] };
  const moved = { type: 'LineString' as const, coordinates: [[1, 2], [9, 9]] as [number, number][] };
  assert.equal(keepAltitude(mine, other), other);
  assert.equal(keepAltitude(mine, moved), moved);
  assert.equal(keepAltitude(null, other), other);
  assert.equal(keepAltitude(mine, null), null);
});
