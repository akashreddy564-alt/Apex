import assert from 'node:assert/strict';
import { it } from 'node:test';

import { offlineMapHtml, readTileRequest, tilesSend } from './offlineMapPage.ts';

const COLORS = { route: '#a00', recorded: '#111', me: '#00f', bg: '#fff', text: '#000' };
const html = offlineMapHtml(
  { path: [[-84.35, 34], [-84.34, 34.01]], miles: true, loop: false, profile: [], stops: [{ name: '</script><b>', atM: 100 }] },
  { look: 'topo', me: null, track: [], recenter: 0 },
  COLORS,
);

it('the page loads nothing: no address in it at all', () => {
  assert.doesNotMatch(html, /https?:|\/\/[a-z]|<link|src="/i);
});
it('a stop’s name can’t end the script, and the script parses', () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new Function(scripts[0]![1]!));
});
it('reads only a request for squares', () => {
  assert.deepEqual(readTileRequest('{"type":"tiles","keys":["10/1/2",5]}'), ['10/1/2']);
  for (const other of ['{"type":"ready"}', 'x', 'null']) assert.equal(readTileRequest(other), null);
});
it('answers the same way in the app and on the web', () => {
  const { script, message } = tilesSend({ '10/1/2': 'abc', '10/1/3': null });
  assert.match(script, /"10\/1\/2":"abc"/);
  assert.deepEqual(JSON.parse(message).tiles, { '10/1/2': 'abc', '10/1/3': null });
});
