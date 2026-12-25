/**
 * lib tests run the raw file, where function order doesn't matter. The app runs
 * it through the worklets compiler, which turns each worklet into a const, so
 * one used above its definition crashes the app on launch.
 */
import { INTRO_DELAY_MS, INTRO_MS, introFrame, introProgress, nextElapsed } from '@/lib/peakIntro';

it('loads and runs as the app compiles it', () => {
  expect(introProgress(nextElapsed(0, null))).toBe(0);
  expect(introProgress(INTRO_DELAY_MS + INTRO_MS)).toBe(1);
  expect(introFrame(1, 390, 844).done).toBe(true);
});
