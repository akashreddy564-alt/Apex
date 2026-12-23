import assert from 'node:assert/strict';
import { it } from 'node:test';
import vm from 'node:vm';

import { mileMarks, readTopoMessage, thinned, topoMapHtml, topoSend, type TopoState } from './topoMap.ts';

const path = [[-118, 36], [-118, 36.05], [-118, 36.1]];
const state: TopoState = { look: 'topo', me: null, track: [], recenter: 0 };
const colors = { route: '#B3261E', recorded: '#000', me: '#00f', bg: '#fff', text: '#000' };
const html = (name = 'Lake') => topoMapHtml('pk.test', { path, stops: [{ name, atM: 1000 }], miles: true, loop: false }, state, colors);

it('writes a page whose script parses, whatever a place is called', () => {
  const page = html('</script><script>alert(1)</script>');
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0][1]));
  assert.doesNotMatch(page, /<script>alert/);
});

it('says so when Mapbox did not load', () => {
  const sent: string[] = [];
  const window: Record<string, unknown> = { ReactNativeWebView: { postMessage: (s: string) => sent.push(s) } };
  vm.runInNewContext([...html().matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1], { window, document: { body: { style: {} } } });
  assert.deepEqual(sent.map(readTopoMessage), [{ type: 'error', reason: 'offline' }]);
});

it('marks miles sparsely enough to read', () => {
  assert.deepEqual(mileMarks(path).map((m) => m.label), ['1', '2', '3', '4', '5', '6']);
  assert.equal(mileMarks([[-118, 36], [-118, 37]]).length, 13);
  assert.deepEqual(mileMarks([[-118, 36]]), []);
});

it('thins a long track but keeps both ends', () => {
  const long = Array.from({ length: 5000 }, (_, i) => [-118, 36 + i / 1e5]);
  const out = thinned(long, 600);
  assert.equal(out.length, 600);
  assert.deepEqual([out[0], out[599]], [[-118, 36], [-118, 36.04999]]);
});

it('sends the same state both ways and reads only its own messages', () => {
  const { script, message } = topoSend({ ...state, me: { at: [-118, 36], accuracyM: 5 } });
  assert.match(script, /^window\.__apexTopo && /);
  assert.deepEqual(JSON.parse(message).state.me.at, [-118, 36]);
  assert.equal(readTopoMessage('nope'), null);
  assert.equal(readTopoMessage('null'), null);
  assert.deepEqual(readTopoMessage('{"type":"moved"}'), { type: 'moved' });
});

it('counts miles as walked, not as drawn', () => {
  // A line of 6.9 mi for a 7.6 mi walk: the 7th mile is on it.
  assert.equal(mileMarks(path, [{ distance_m: 0 }, { distance_m: 12_230 }]).at(-1)!.label, '7');
  // Lengths that can't be the same walk are ignored.
  assert.equal(mileMarks(path, [{ distance_m: 0 }, { distance_m: 40_000 }]).length, 6);
});
