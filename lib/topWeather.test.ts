import assert from 'node:assert/strict';
import { it } from 'node:test';

import { degrees, parseTopForecast, snowLabel, topForecastUrl, topPoint, windLevel } from './topWeather.ts';

const path = { coordinates: [[-118, 36], [-118, 36.1]] };

it('finds the highest point on the line, not just its end', () => {
  const top = topPoint({ path, elevation_profile: [{ distance_m: 0, elevation_m: 2500 }, { distance_m: 5000, elevation_m: 4400 }, { distance_m: 10_000, elevation_m: 3000 }] })!;
  assert.equal(top.elevationM, 4400);
  assert.ok(Math.abs(top.lat - 36.05) < 1e-4);
});

it('leaves out trails whose top is barely above the bottom, or unmeasured', () => {
  assert.equal(topPoint({ path, elevation_profile: [{ distance_m: 0, elevation_m: 100 }, { distance_m: 900, elevation_m: 350 }] }), null);
  assert.equal(topPoint({ path, elevation_profile: [] }), null);
});

it('asks for the height, and wind at the nearest level', () => {
  const url = topForecastUrl({ lat: 36.5785, lon: -118.292, elevationM: 4413 });
  assert.match(url, /elevation=4413/);
  assert.match(url, /hourly=wind_speed_600hPa/);
  assert.equal(windLevel(400), null);
  assert.equal(windLevel(3100), 700);
});

it('uses the stronger wind: gusts near the ground do not change with height', () => {
  const [wed, thu] = parseTopForecast({
    daily: {
      time: ['2026-12-23', '2026-12-24'],
      temperature_2m_max: [6.6, 7.9],
      temperature_2m_min: [-8.4, -2.3],
      apparent_temperature_min: [-24.1, null],
      wind_gusts_10m_max: [39.4, 36.9],
      snowfall_sum: [0, 3.07],
    },
    hourly: { time: ['2026-12-23T00:00', '2026-12-23T12:00', '2026-12-24T01:00'], wind_speed_600hPa: [31, 54.2, 20] },
  });
  assert.equal(wed.windMph, 54.2);
  assert.equal(thu.windMph, 36.9);
  assert.equal(thu.feelsLowF, null);
  assert.equal(degrees(wed.feelsLowF!), '−24°');
  assert.equal(degrees(-0.3), '0°');
  assert.equal(snowLabel(thu.snowIn), '3 in snow');
  assert.equal(snowLabel(0), null);
});

it('reads a broken answer as no days', () => {
  assert.deepEqual(parseTopForecast(null), []);
  assert.deepEqual(parseTopForecast({ daily: { time: ['2026-12-23'], temperature_2m_max: [null], temperature_2m_min: [1] } }), []);
});
