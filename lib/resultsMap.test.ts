import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapPins, PINS_MAX, pinsMessage, pinsScript, readMapMessage, resultsMapHtml, type MapColors } from './resultsMap.ts';
import type { TrailHit } from './trailSearchRules.ts';

const hit = (id: string, point: [number, number] | null, name = `Trail ${id}`): TrailHit => ({
  id, name, region: 'Morrison, CO', tag: null, wellKnown: id === 'a', point, awayM: 1000,
});
const colors: MapColors = { known: '#94552A', other: '#5A6B7A', center: '#2F6FB0', bg: '#F3F0E8', card: '#fff', text: '#111', muted: '#666' };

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
    assert.equal(html.split('</script>').length, 3, 'only the two real script ends');
    assert.match(html, /\\u003c\/script>/);
  });
  it('uses the light outdoors map, or a dark one', () => {
    assert.match(resultsMapHtml('pk', [], [-105, 39], colors, false), /outdoors-v12/);
    assert.match(resultsMapHtml('pk', [], [-105, 39], colors, true), /dark-v11/);
  });
});

describe('moving pins without a reload', () => {
  const pins = [{ id: 't1', name: 'Mist </script> Trail', region: 'CA', lon: -119.5, lat: 37.7, wellKnown: true }];
  it('posts a message the page reads', () => {
    const msg = JSON.parse(pinsMessage(pins, [-119.6, 37.8]));
    assert.equal(msg.type, 'pins');
    assert.equal(msg.pins[0].id, 't1');
    assert.deepEqual(msg.center, [-119.6, 37.8]);
  });
  it('injects a call that is safe to run', () => {
    const js = pinsScript(pins, null);
    assert.ok(js.startsWith('window.__apexSetPins && window.__apexSetPins('));
    assert.ok(!js.includes('</script>'));
    assert.ok(js.trim().endsWith('true;'));
  });
  it('the page listens for both', () => {
    const html = resultsMapHtml('tok', pins, null, { known: '#a', other: '#b', center: '#c', bg: '#d', card: '#e', text: '#f', muted: '#0' }, false);
    assert.ok(html.includes('window.__apexSetPins = setPins'));
    assert.ok(html.includes("msg.type === 'pins'"));
  });
});
