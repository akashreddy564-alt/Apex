import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { megabytes, readTileKey, TILES_MAX, TILE_MAX_ZOOM, tileKey, tileUrl, trailTiles } from './offlineTiles.ts';

/** Vickery Creek, about 4 km. */
const SHORT = [[-84.355, 34.008], [-84.351, 34.013], [-84.345, 34.018]];
const at = (lon: number, lat: number, z: number) => {
  const n = 2 ** z;
  return `${z}/${Math.floor(((lon + 180) / 360) * n)}/${Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)}`;
};

describe('trailTiles', () => {
  it('covers the whole path at every level, and the ground beside it', () => {
    const keys = new Set(trailTiles(SHORT).map(tileKey));
    for (let z = 10; z <= TILE_MAX_ZOOM; z++) {
      for (let i = 0; i <= 200; i++) {
        const [a, b] = i < 100 ? [SHORT[0]!, SHORT[1]!] : [SHORT[1]!, SHORT[2]!];
        const t = (i % 100) / 100;
        assert.ok(keys.has(at(a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, z)), `z${z} step ${i}`);
      }
    }
    assert.ok(keys.has(at(-84.358, 34.008, 16)));
    assert.equal(keys.size, trailTiles(SHORT).length, 'no square twice');
    assert.ok(keys.size < 200, `${keys.size}`);
  });
  it('a very long trail loses the closest levels, never its far ones', () => {
    const long = trailTiles([[-84.2, 34.6], [-83, 35.6], [-80, 37], [-75, 41], [-69, 45.9]]);
    assert.ok(long.length > 0 && long.length <= TILES_MAX, `${long.length}`);
    assert.equal(long[0]!.z, 10);
    assert.ok(Math.max(...long.map((t) => t.z)) < TILE_MAX_ZOOM);
  });
  it('nothing without a line', () => {
    assert.deepEqual(trailTiles([]), []);
    assert.deepEqual(trailTiles([[-84, 34]]), []);
  });
});

describe('keys and links', () => {
  it('reads only its own keys', () => {
    assert.deepEqual(readTileKey('15/8712/13021'), { z: 15, x: 8712, y: 13021 });
    for (const bad of ['../../x', '15/1', '15/1/2/3', 7, null]) assert.equal(readTileKey(bad), null);
  });
  it('the survey’s address has the row before the column', () => {
    assert.match(tileUrl({ z: 15, x: 1, y: 2 }), /USGSTopo\/MapServer\/tile\/15\/2\/1$/);
  });
  it('sizes are whole megabytes', () => {
    assert.equal(megabytes(5_300_000), '5 MB');
    assert.equal(megabytes(10), '1 MB');
  });
});
