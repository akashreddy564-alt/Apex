import assert from 'node:assert/strict';
import { it } from 'node:test';

import { alertsUrl, parseAlerts, untilLabel } from './weatherAlerts.ts';

const NOW = Date.parse('2026-12-23T12:00:00-08:00');
const alert = (over: Record<string, unknown>) => ({
  features: [{ properties: { id: 'a', event: 'Winter Storm Warning', status: 'Actual', messageType: 'Alert', severity: 'Severe', ends: '2026-12-25T01:00:00-08:00', expires: '2026-12-23T22:00:00-08:00', ...over } }],
});

it('lists each alert once, worst first, with when it really ends', () => {
  const list = parseAlerts([
    alert({ event: 'Flood Advisory', severity: 'Minor' }),
    alert({}),
    alert({ id: 'b', ends: '2026-12-26T01:00:00-08:00' }),
  ], NOW);
  assert.deepEqual(list.map((a) => a.event), ['Winter Storm Warning', 'Flood Advisory']);
  assert.equal(untilLabel(list[0].until), 'Until Sat 1:00 am');
});

it('drops tests, cancelled and finished alerts', () => {
  assert.deepEqual(parseAlerts([alert({ status: 'Test' }), alert({ messageType: 'Cancel' }), alert({ ends: '2026-12-23T01:00:00-08:00' })], NOW), []);
});

it('never reads a failure as no alerts', () => {
  assert.throws(() => parseAlerts([{ title: 'Service unavailable' }], NOW));
  assert.throws(() => parseAlerts([null], NOW));
  assert.deepEqual(parseAlerts([{ features: [] }], NOW), []);
});

it('asks for a rounded point', () => {
  assert.equal(alertsUrl({ lat: 36.57851, lon: -118.2 }), 'https://api.weather.gov/alerts/active?point=36.58,-118.2');
  assert.equal(untilLabel(null), null);
});
