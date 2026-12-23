import assert from 'node:assert/strict';
import { it } from 'node:test';

import { expectedFinish, planMessage, startOn } from './hikePlan.ts';

const start = new Date(2026, 11, 24, 5, 0);
const plan = { trail: 'Mount Whitney Trail', region: 'Lone Pine, CA', numbers: '21.1 mi, 6,644 ft of climb', start, walkingSeconds: 21 * 3600 + 60, trailhead: { lat: 36.58701, lon: -118.24009 } };

it('says when, where and when to worry, with the day it really ends', () => {
  const text = planMessage(plan);
  assert.match(text, /Start: Thu, Dec 24, 5:00 am/);
  assert.match(text, /Expected finish: about Fri, Dec 25, 2:15 am, plus breaks/);
  assert.match(text, /query=36\.58701,-118\.24009/);
  assert.match(text, /call 911/);
});

it('leaves out what is not known', () => {
  const text = planMessage({ ...plan, numbers: null, walkingSeconds: null, trailhead: null });
  assert.doesNotMatch(text, /finish|Distance|Trailhead|null/);
  assert.equal(expectedFinish(start, 0), null);
});

it('starts on the day picked, across a month end', () => {
  assert.equal(startOn(new Date(2026, 11, 30, 22), 3, 6 * 60 + 30).getTime(), new Date(2027, 0, 2, 6, 30).getTime());
});
