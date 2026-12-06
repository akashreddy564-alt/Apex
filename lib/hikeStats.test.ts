import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gpsBlendCorrector, openTopoDataCorrector } from './altitude.ts';
import {
  applyAltitudeStep,
  applyRecordingEvent,
  formatPace,
  isRealMove,
  nextRecordingPhase,
  paceSecondsPerKm,
  recentPaceSecondsPerKm,
  recordingPhase,
  splitClock,
  totalSeconds,
  type RecordingClock,
} from './hikeStats.ts';
import { backgroundRecordingAvailable } from './recordingEnvironment.ts';

test('smoothed altitude ignores jitter inside the threshold and counts loss', () => {
  const corrector = gpsBlendCorrector(1);
  let smoothed: number | null = null;
  let climb = { elevationGainM: 0, elevationLossM: 0, baseline: null as number | null };
  const samples = [100, 101, 110, 112, 100];
  for (const altitude of samples) {
    smoothed = corrector.correct(smoothed, { altitude, latitude: 0, longitude: 0 });
    climb = applyAltitudeStep(climb, smoothed);
  }
  assert.ok(climb.elevationGainM >= 9);
  assert.ok(climb.elevationLossM >= 9);
  assert.equal(openTopoDataCorrector.correct(50, { altitude: 80, latitude: 1, longitude: 2 }), null);
});

test('pace and total time ignore a pause that moving time already excluded', () => {
  assert.equal(paceSecondsPerKm(0, 60), null);
  assert.equal(paceSecondsPerKm(1000, 600), 600);
  assert.equal(formatPace(600), '10:00 /km');
  assert.equal(totalSeconds(1_000, 11_000), 10);
});

test('a pause is excluded from moving time and kept in the total', () => {
  const started = 0;
  const clock = splitClock(started, 20_000, 50_000, 80_000);
  assert.equal(clock.total, 80);
  assert.equal(clock.paused, 50);
  assert.equal(clock.moving, 30);
  assert.equal(splitClock(started, 0, null, 10_000).moving, 10);
});

test('recording only moves through start, pause, resume, and stop', () => {
  assert.equal(recordingPhase(null), 'idle');
  assert.equal(recordingPhase({ pausedAt: null }), 'recording');
  assert.equal(recordingPhase({ pausedAt: 10 }), 'paused');
  assert.equal(nextRecordingPhase('idle', 'pause'), 'idle');
  assert.equal(nextRecordingPhase('idle', 'start'), 'recording');
  assert.equal(nextRecordingPhase('recording', 'pause'), 'paused');
  assert.equal(nextRecordingPhase('paused', 'resume'), 'recording');
  assert.equal(nextRecordingPhase('paused', 'stop'), 'idle');
  assert.equal(nextRecordingPhase('recording', 'start'), 'recording');
});

test('a second start keeps the open hike and stop clears it', () => {
  const started = applyRecordingEvent(null, 'start', 1_000, (): RecordingClock => ({
    startedAt: 1_000,
    pausedAt: null,
    pausedMs: 0,
  }));
  assert.ok(started);
  const again = applyRecordingEvent(started, 'start', 9_000, () => ({
    startedAt: 9_000,
    pausedAt: null,
    pausedMs: 0,
  }));
  assert.equal(again?.startedAt, 1_000);
  const paused = applyRecordingEvent(started, 'pause', 5_000);
  assert.equal(paused?.pausedAt, 5_000);
  assert.equal(applyRecordingEvent(paused, 'pause', 6_000), paused);
  const resumed = applyRecordingEvent(paused, 'resume', 8_000);
  assert.equal(resumed?.pausedAt, null);
  assert.equal(resumed?.pausedMs, 3_000);
  assert.equal(applyRecordingEvent(resumed, 'stop', 9_000), null);
  assert.equal(applyRecordingEvent(null, 'stop', 9_000), null);
  assert.equal(applyRecordingEvent(null, 'pause', 9_000), null);
});

test('background recording is off in Expo Go and on the web', () => {
  assert.equal(backgroundRecordingAvailable('ios', 'storeClient'), false);
  assert.equal(backgroundRecordingAvailable('web', 'bare'), false);
  assert.equal(backgroundRecordingAvailable('ios', 'bare'), true);
  assert.equal(backgroundRecordingAvailable('android', 'standalone'), true);
});

test('isRealMove ignores GPS wander under the fix accuracy or 5 m', () => {
  assert.equal(isRealMove(3, null), false);
  assert.equal(isRealMove(6, null), true);
  assert.equal(isRealMove(8, 12), false);
  assert.equal(isRealMove(13, 12), true);
  // A poor fix can't swallow real steps: the floor caps at 15 m.
  assert.equal(isRealMove(16, 25), true);
});

test('recentPaceSecondsPerKm is null standing still and real pace walking', () => {
  const base = 1_000_000;
  // ~1.11 m per 0.00001° latitude; 10 points, 10 s apart, ~11 m each: ~100 m (9 steps) in 90 s.
  const walking = Array.from({ length: 10 }, (_, i) => ({ latitude: 47 + i * 0.0001, longitude: -121, timestamp: base + i * 10_000 }));
  const now = base + 90_000;
  const pace = recentPaceSecondsPerKm(walking, now);
  assert.ok(pace != null && pace > 860 && pace < 940, `pace ${pace}`);
  // Stand still for two minutes: no new points, so the window is empty.
  assert.equal(recentPaceSecondsPerKm(walking, now + 120_000), null);
  // A couple of metres of wander is not pace.
  const still = [
    { latitude: 47, longitude: -121, timestamp: base },
    { latitude: 47.00001, longitude: -121, timestamp: base + 30_000 },
  ];
  assert.equal(recentPaceSecondsPerKm(still, base + 60_000), null);
});
