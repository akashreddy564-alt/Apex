import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { coverFrame, encodePolyline, framedMapUrl, mapCoverUrl, projectOnCover, trailCover } from './trailCover.ts';

const path = {
  type: 'LineString' as const,
  coordinates: [
    [-120.2, 38.5],
    [-120.95, 40.7],
    [-126.453, 43.252],
  ] as [number, number][],
};

describe('encodePolyline', () => {
  it('matches the reference example from the polyline spec', () => {
    assert.equal(encodePolyline(path.coordinates), '_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });
});

describe('mapCoverUrl', () => {
  it('draws the route on a label-free satellite image', () => {
    const url = mapCoverUrl(path, 'pk.test');
    assert.ok(url);
    assert.ok(url.startsWith('https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/'));
    assert.ok(url.includes(`path-4+EDE6D6-0.9(${encodeURIComponent('_p~iF~ps|U_ulLnnqC_mqNvxq`@')})`));
    assert.ok(url.includes('/auto/600x340@2x?'));
    assert.ok(url.includes('access_token=pk.test'));
  });

  it('can ask for a taller hero-sized image', () => {
    const url = mapCoverUrl(path, 'pk.test', { width: 400, height: 520 });
    assert.ok(url?.includes('/auto/400x520@2x?'));
  });

  it('gives no image without a token or a drawable route', () => {
    assert.equal(mapCoverUrl(path, undefined), null);
    assert.equal(mapCoverUrl(path, ''), null);
    assert.equal(mapCoverUrl({ type: 'LineString', coordinates: [[-120, 38]] }, 'pk.test'), null);
  });

  it('thins long recordings so the URL stays short', () => {
    const long = Array.from({ length: 3000 }, (_, i) => [-120 + i * 1e-4, 38 + i * 1e-4] as [number, number]);
    const url = mapCoverUrl({ type: 'LineString', coordinates: long }, 'pk.test');
    assert.ok(url && url.length < 8000);
  });
});

describe('trailCover', () => {
  const log = (photos: string[], created_at: string) => ({ trail_id: 't1', photos, created_at });

  it('prefers the newest hike photo of that trail', () => {
    const cover = trailCover('t1', path, [
      log(['file:///old.jpg'], '2026-09-01T00:00:00Z'),
      log(['file:///new.jpg', 'file:///second.jpg'], '2026-10-01T00:00:00Z'),
      { trail_id: 't2', photos: ['file:///other.jpg'], created_at: '2026-10-09T00:00:00Z' },
    ], 'pk.test');
    assert.deepEqual(cover, { kind: 'photo', uri: 'file:///new.jpg' });
  });

  it('skips cloud-only photo refs it cannot show directly', () => {
    const cover = trailCover('t1', path, [log(['sb:u/1.jpg'], '2026-10-01T00:00:00Z')], 'pk.test');
    assert.equal(cover?.kind, 'map');
  });

  it('passes the image size through to the satellite fallback', () => {
    const cover = trailCover('t1', path, [], 'pk.test', { width: 400, height: 520 });
    assert.ok(cover?.uri.includes('/auto/400x520@2x?'));
  });

  it('falls back to the satellite route image, then to nothing', () => {
    assert.equal(trailCover('t1', path, [], 'pk.test')?.kind, 'map');
    assert.equal(trailCover('t1', path, [], undefined), null);
  });
});

describe('framed covers', () => {
  const size = { width: 400, height: 480 };
  const trail = {
    type: 'LineString' as const,
    coordinates: [
      [-112.951, 37.259],
      [-112.948, 37.266],
      [-112.946, 37.27],
    ] as [number, number][],
  };

  it('fits every point inside the padding', () => {
    const frame = coverFrame(trail, size, 60)!;
    const points = projectOnCover(trail.coordinates, frame);
    for (const p of points) {
      assert.ok(p.x >= 60 - 0.5 && p.x <= 340 + 0.5, `x ${p.x}`);
      assert.ok(p.y >= 60 - 0.5 && p.y <= 420 + 0.5, `y ${p.y}`);
    }
    // The tighter side touches the padding: the route fills the frame.
    const ys = points.map((p) => p.y);
    assert.ok(Math.abs(Math.min(...ys) - 60) < 0.5 && Math.abs(Math.max(...ys) - 420) < 0.5);
  });

  it('puts north at the top', () => {
    const frame = coverFrame(trail, size)!;
    const [start, , end] = projectOnCover(trail.coordinates, frame);
    assert.ok(end.y < start.y);
  });

  it('caps the zoom for a tiny route and needs two points', () => {
    const tiny = { type: 'LineString' as const, coordinates: [[-112.95, 37.26], [-112.95, 37.26001]] as [number, number][] };
    assert.equal(coverFrame(tiny, size)!.zoom, 17);
    assert.equal(coverFrame({ type: 'LineString', coordinates: [[-112.95, 37.26]] }, size), null);
  });

  it('asks Mapbox for that exact center and zoom', () => {
    const frame = coverFrame(trail, size)!;
    const url = framedMapUrl(trail, 'pk.test', frame)!;
    assert.match(url, new RegExp(`/${frame.lng.toFixed(6)},${frame.lat.toFixed(6)},${frame.zoom.toFixed(3)}/400x480@2x`));
    assert.ok(!url.includes('/auto/'));
    assert.equal(framedMapUrl(trail, undefined, frame), null);
  });

  it('trailCover returns the frame only when asked', () => {
    const framed = trailCover('t1', trail, [], 'pk.test', size, { framed: true });
    assert.equal(framed?.kind, 'map');
    assert.ok(framed?.kind === 'map' && framed.frame);
    const plain = trailCover('t1', trail, [], 'pk.test', size);
    assert.ok(plain?.kind === 'map' && !plain.frame);
  });
});
