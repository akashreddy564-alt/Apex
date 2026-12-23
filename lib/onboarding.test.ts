import assert from 'node:assert/strict';
import { test } from 'node:test';

import { INTERESTS, interestReply, onboardingSteps, parseOnboarding, suggestedGoal, toggleInterest } from './onboarding.ts';
import { GOAL_PRESETS } from './weeklyGoal.ts';

test('every suggested goal is one of the goal presets', () => {
  for (const band of ['short', 'medium', 'long', null] as const) {
    assert.ok(GOAL_PRESETS.distance.includes(suggestedGoal(band, 'distance')));
    assert.ok(GOAL_PRESETS.elevation.includes(suggestedGoal(band, 'elevation')));
  }
});

test('longer hikers get bigger goals', () => {
  assert.ok(suggestedGoal('long', 'distance') > suggestedGoal('short', 'distance'));
  assert.equal(suggestedGoal(null, 'distance'), suggestedGoal('medium', 'distance'));
});

test('toggleInterest adds and removes', () => {
  assert.deepEqual(toggleInterest([], 'Lakes'), ['Lakes']);
  assert.deepEqual(toggleInterest(['Lakes', 'Summits'], 'Lakes'), ['Summits']);
  assert.deepEqual(toggleInterest(['Lakes', 'Summits'], 'A bit of everything'), ['A bit of everything']);
  assert.deepEqual(toggleInterest(['A bit of everything'], 'Lakes'), ['Lakes']);
});

test('the goat answers every pick differently', () => {
  const replies = [interestReply([]), ...INTERESTS.map((i) => interestReply([i])), interestReply(['Lakes', 'Summits'])];
  assert.equal(new Set(replies).size, replies.length);
});

test('parseOnboarding keeps only known values', () => {
  assert.deepEqual(parseOnboarding({ seen: true, band: 'long', interests: ['Lakes', 'Bowling', 'Solitude'] }), {
    seen: true,
    band: 'long',
    interests: ['Lakes'],
  });
  assert.deepEqual(parseOnboarding(undefined), { seen: false, band: null, interests: [] });
  assert.deepEqual(parseOnboarding({ seen: 'yes', band: 'huge', interests: 'Lakes' }), {
    seen: false,
    band: null,
    interests: [],
  });
});

test('the feed comes right before sign-up, and both need an account server', () => {
  const steps = onboardingSteps(true);
  assert.deepEqual(steps.slice(-2), ['feed', 'account']);
  assert.deepEqual(onboardingSteps(false), ['interests', 'goal', 'location', 'trails']);
});
