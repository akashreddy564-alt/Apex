import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import vm from 'node:vm';

import { mapCodeHtml, type MapCenter, type MapPin, mapPins, PINS_MAX, pinsMessage, pinsScript, readMapMessage, resultsMapHtml, type MapColors } from './resultsMap.ts';
import type { TrailHit } from './trailSearchRules.ts';

const hit = (id: string, point: [number, number] | null, name = `Trail ${id}`): TrailHit => ({
  id, name, region: 'Morrison, CO', tag: null, wellKnown: id === 'a', point, awayM: 1000,
});
const colors: MapColors = { trail: '#94552A', you: '#1A7CFF', bg: '#F3F0E8', card: '#fff', text: '#111', muted: '#666' };

describe('results map', () => {
  it('opens the nearest pin to a tap anywhere within 22 points of it', () => {
    const html = resultsMapHtml('pk.x', mapPins([hit('a', [-105.2, 39.6])]), null, colors, false);
    assert.match(html, /queryRenderedFeatures\(\[\[p\.x - 22, p\.y - 22\], \[p\.x \+ 22, p\.y \+ 22\]\]/);
    assert.doesNotMatch(html, /map\.on\('click', 'pins'/);
  });
  it('pins each trail with a point once, in the order given', () => {
    const pins = mapPins([hit('a', [-105.2, 39.6]), hit('b', null), hit('a', [-105.2, 39.6]), hit('c', [-105.1, 39.7])]);
    assert.deepEqual(pins.map((p) => p.id), ['a', 'c']);
    assert.equal(pins[0]!.wellKnown, true);
    assert.equal(pins[1]!.wellKnown, false);
  });
  it('leaves out points that are not numbers, and stops at the most a phone can show', () => {
    assert.equal(mapPins([hit('x', [Number.NaN, 39])]).length, 0);
    const many = Array.from({ length: PINS_MAX + 10 }, (_, i) => hit(`t${i}`, [-105 + i / 100, 39]));
    assert.equal(mapPins(many).length, PINS_MAX);
  });
  it('reads only its own messages', () => {
    assert.deepEqual(readMapMessage('{"type":"open","id":"t1"}'), { type: 'open', id: 't1' });
    assert.deepEqual(readMapMessage('{"type":"ready"}'), { type: 'ready' });
    assert.deepEqual(readMapMessage('{"type":"error","reason":"token"}'), { type: 'error', reason: 'token' });
    assert.equal(readMapMessage('{"type":"open","id":4}'), null);
    assert.equal(readMapMessage('not json'), null);
    assert.equal(readMapMessage('{"type":"other"}'), null);
  });
  it('a trail name cannot end the script', () => {
    const html = resultsMapHtml('pk.test', mapPins([hit('a', [-105, 39], '</script><script>alert(1)</script>')]), null, colors, false);
    assert.equal(html.split('</script>').length, 4, 'only the three real script ends');
    assert.match(html, /\\u003c\/script>/);
  });
  it('uses the light outdoors map, or a dark one', () => {
    assert.match(resultsMapHtml('pk', [], { point: [-105, 39], you: true }, colors, false), /outdoors-v12/);
    assert.match(resultsMapHtml('pk', [], { point: [-105, 39], you: true }, colors, true), /dark-v11/);
  });
});

describe('moving pins without a reload', () => {
  const pins = [{ id: 't1', name: 'Mist </script> Trail', region: 'CA', lon: -119.5, lat: 37.7, wellKnown: true }];
  it('posts a message the page reads', () => {
    const msg = JSON.parse(pinsMessage(pins, { point: [-119.6, 37.8], you: true }));
    assert.equal(msg.type, 'pins');
    assert.equal(msg.pins[0].id, 't1');
    assert.deepEqual(msg.center, { point: [-119.6, 37.8], you: true });
  });
  it('injects a call that is safe to run', () => {
    const js = pinsScript(pins, null);
    assert.ok(js.startsWith('window.__apexSetPins && window.__apexSetPins('));
    assert.ok(!js.includes('</script>'));
    assert.ok(js.trim().endsWith('true;'));
  });
  it('reads the page saying it can take pins', () => {
    assert.deepEqual(readMapMessage('{"type":"boot"}'), { type: 'boot' });
  });
});

/** Runs the page's own scripts with a stand-in for Mapbox. */
function openPage(pins: MapPin[] = [], center: MapCenter | null = null) {
  const sent: { type: string; reason?: string }[] = [];
  const timers: { run: () => void; ms: number }[] = [];
  const maps: { options: Record<string, unknown>; on: Record<string, (e?: unknown) => void>; data: unknown[]; fits: number }[] = [];
  const markers: string[] = [];
  const element = () => ({ className: '', style: { setProperty: () => {} } });
  class Bounds { all: unknown[]; constructor(a: unknown) { this.all = [a]; } extend(p: unknown) { this.all.push(p); } }
  class FakeMap {
    me = { options: {} as Record<string, unknown>, on: {} as Record<string, (e?: unknown) => void>, data: [] as unknown[], fits: 0 };
    touchZoomRotate = { disableRotation: () => {} };
    constructor(options: Record<string, unknown>) { this.me.options = options; maps.push(this.me); }
    on(name: string, run: unknown) { if (typeof run === 'function') this.me.on[name] = run as () => void; }
    once(name: string, run: () => void) { this.me.on[name] = run; }
    addControl() {} addImage() {} addLayer() {}
    addSource(_: string, source: { data: unknown }) { this.me.data.push(source.data); }
    getSource() { return { setData: (d: unknown) => this.me.data.push(d) }; }
    fitBounds() { this.me.fits++; } easeTo() { this.me.fits++; }
  }
  class Marker {
    constructor({ element: el }: { element: { className: string } }) { markers.push(el.className); }
    setLngLat() { return this; } addTo() { return this; } remove() {}
  }
  const canvas = { getContext: () => new Proxy({}, { get: () => () => ({}), set: () => true }) };
  const window: Record<string, unknown> = {
    ReactNativeWebView: { postMessage: (s: string) => sent.push(JSON.parse(s)) },
    addEventListener: () => {},
    mapboxgl: { Map: FakeMap, Marker, LngLatBounds: Bounds, AttributionControl: class {} },
  };
  const page = vm.createContext({
    window, mapboxgl: window.mapboxgl, setTimeout: (run: () => void, ms: number) => timers.push({ run, ms }),
    document: { body: { style: {} }, createElement: (tag: string) => (tag === 'canvas' ? canvas : element()), getElementById: () => null },
  });
  const scripts = [...resultsMapHtml('pk', pins, center, colors, false).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  return { sent, timers, maps, markers, scripts, run: (code: string) => vm.runInContext(code, page) };
}

describe('opening quickly', () => {
  const pin = { id: 't1', name: 'Mist Trail', region: 'CA', lon: -119.5, lat: 37.7, wellKnown: true };
  const you: MapCenter = { point: [-119.6, 37.8], you: true };

  it('takes the hiker’s position while the map’s code still loads, and opens there', () => {
    const p = openPage();
    p.run(p.scripts[0]!);
    assert.deepEqual(p.sent, [{ type: 'boot' }]);
    p.run(pinsScript([], you));
    p.run(p.scripts[1]!);
    assert.equal(p.maps.length, 1);
    assert.deepEqual([...(p.maps[0]!.options.center as number[])], you.point);
    assert.deepEqual(p.markers, ['you']);
  });
  it('with nothing to go on, waits a moment before showing the whole country, and makes one map', () => {
    const p = openPage();
    p.scripts.forEach(p.run);
    assert.equal(p.maps.length, 0);
    p.run(pinsScript([pin], you));
    assert.equal(p.maps.length, 1);
    p.timers.filter((t) => t.ms < 1000).forEach((t) => t.run());
    assert.equal(p.maps.length, 1);
    const alone = openPage();
    alone.scripts.forEach(alone.run);
    alone.timers.filter((t) => t.ms < 1000).forEach((t) => t.run());
    assert.equal(alone.maps[0]!.options.zoom, 3);
  });
  it('shows once its style is in, without waiting for every tile, with pins that came meanwhile', () => {
    const p = openPage([], you);
    p.scripts.forEach(p.run);
    p.run(pinsScript([pin], you));
    const map = p.maps[0]!;
    assert.equal(map.on.load, undefined);
    map.on['style.load']!();
    assert.equal((map.data[0] as { features: unknown[] }).features.length, 1);
    map.on.render!();
    assert.equal(p.sent.at(-1)!.type, 'ready');
  });
  it('a map that can’t start says so: no style, or too slow', () => {
    const p = openPage([], you);
    p.scripts.forEach(p.run);
    p.maps[0]!.on.error!({ error: { message: 'Failed to fetch' } });
    assert.equal(p.sent.at(-1)!.type, 'error');
    const slow = openPage([], you);
    slow.run(slow.scripts[0]!);
    slow.timers[0]!.run();
    assert.deepEqual(slow.sent.at(-1), { type: 'error', reason: 'slow' });
  });
  it('once it shows, a missing tile or a late timer is not a failure', () => {
    const p = openPage([pin], you);
    p.scripts.forEach(p.run);
    p.maps[0]!.on['style.load']!();
    p.maps[0]!.on.render!();
    p.maps[0]!.on.error!({ error: { message: 'Failed to fetch' } });
    p.timers.forEach((t) => t.run());
    assert.equal(p.sent.at(-1)!.type, 'ready');
  });
  it('a searched place doesn’t look like the hiker', () => {
    const p = openPage([pin], { point: [-104.99, 39.74], you: false });
    p.scripts.forEach(p.run);
    assert.deepEqual(p.markers, ['place']);
  });
  it('the preload fetches the same code and makes no map', () => {
    const src = /<script src="([^"]+)"/;
    assert.equal(src.exec(mapCodeHtml())![1], src.exec(resultsMapHtml('pk', [], null, colors, false))![1]);
    assert.doesNotMatch(mapCodeHtml(), /new mapboxgl|accessToken/);
  });
});
