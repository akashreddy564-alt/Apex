import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  clockLabel,
  dayLabel,
  daylightLabel,
  directionsUrl,
  latestStart,
  parseTrailForecast,
  skyLabel,
  trailForecastUrl,
  trailheadPoint,
} from './trailInfo.ts';

describe('trailheadPoint', () => {
  it('prefers the trailhead, falls back to where the line starts', () => {
    assert.deepEqual(trailheadPoint({ trailhead: [-113.0, 37.26], path: { coordinates: [[-1, 1]] } }), { lat: 37.26, lon: -113 });
    assert.deepEqual(trailheadPoint({ trailhead: null, path: { coordinates: [[-121.7, 47.5, 300]] } }), { lat: 47.5, lon: -121.7 });
    assert.equal(trailheadPoint({ path: { coordinates: [] } }), null);
    assert.equal(trailheadPoint({ trailhead: [200, 10] }), null);
  });
});

describe('links', () => {
  it('opens Apple Maps on iOS, Google elsewhere', () => {
    assert.equal(directionsUrl({ lat: 37.26, lon: -113 }, 'ios'), 'https://maps.apple.com/?daddr=37.260000,-113.000000&dirflg=d');
    assert.match(directionsUrl({ lat: 37.26, lon: -113 }, 'android'), /google\.com\/maps\/dir\/\?api=1&destination=37\.260000,-113\.000000$/);
  });

  it('rounds the forecast point to about a kilometre', () => {
    assert.match(trailForecastUrl({ lat: 37.26789, lon: -112.94812 }), /latitude=37\.27&longitude=-112\.95/);
  });
});

describe('parseTrailForecast', () => {
  it('reads the days with trailhead-local sun times, skipping broken rows', () => {
    const days = parseTrailForecast({
      daily: {
        time: ['2026-12-11', '2026-12-12', '2026-12-13'],
        temperature_2m_max: [48.2, 51, null],
        temperature_2m_min: [30, 33, 31],
        precipitation_probability_max: [10, null, 80],
        weather_code: [1, 61, 3],
        sunrise: ['2026-12-11T07:38', '2026-12-12T07:39', '2026-12-13T07:40'],
        sunset: ['2026-12-11T17:10', '2026-12-12T17:10', '2026-12-13T17:11'],
      },
    });
    assert.equal(days.length, 2);
    assert.deepEqual(days[0], { date: '2026-12-11', highF: 48.2, lowF: 30, precipPct: 10, code: 1, sunrise: '07:38', sunset: '17:10' });
    assert.equal(days[1]!.precipPct, 0);
    assert.deepEqual(parseTrailForecast(null), []);
  });
});

describe('daylight', () => {
  const day = { sunrise: '07:38', sunset: '17:10' };

  it('latest start finishes by sunset at the usual pace, on a quarter hour', () => {
    assert.equal(latestStart(day, 2 * 3600 + 40 * 60), '14:30');
    assert.equal(latestStart(day, 2 * 3600 + 41 * 60), '14:15');
    assert.equal(latestStart(day, null), null);
    assert.equal(latestStart(day, 11 * 3600), null);
  });

  it('labels clocks, daylight and days', () => {
    assert.equal(clockLabel('17:10'), '5:10 pm');
    assert.equal(clockLabel('00:05'), '12:05 am');
    assert.equal(clockLabel('12:00'), '12:00 pm');
    assert.equal(daylightLabel(day), '9h 32m of daylight');
    assert.equal(dayLabel(0, '2026-12-11'), 'Today');
    assert.equal(dayLabel(2, '2026-12-13'), 'Sun');
  });

  it('names the sky', () => {
    assert.equal(skyLabel(0), 'Clear');
    assert.equal(skyLabel(63), 'Rain');
    assert.equal(skyLabel(73), 'Snow');
    assert.equal(skyLabel(95), 'Thunderstorms');
  });
});
