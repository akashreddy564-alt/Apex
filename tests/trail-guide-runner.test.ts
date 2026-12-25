import AsyncStorage from '@react-native-async-storage/async-storage';

import whitney from './fixtures-whitney.json';
import type { LocationFix } from '@/lib/activeHike';
import { nearestOnLine, pointAlong, trailLine, type LonLat } from '@/lib/trailLine';

const mockSchedule = jest.fn((..._args: unknown[]) => Promise.resolve('id'));
const mockDismiss = jest.fn((..._args: unknown[]) => Promise.resolve());
jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: (request: unknown) => mockSchedule(request),
  dismissNotificationAsync: (id: string) => mockDismiss(id),
}));
jest.mock('expo-location', () => ({ Accuracy: { High: 4 }, ActivityType: { Fitness: 3 } }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));

/* eslint-disable @typescript-eslint/no-require-imports */
type Modules = {
  hike: typeof import('@/lib/activeHike');
  runner: typeof import('@/lib/trailGuideRunner');
  task: typeof import('@/lib/locationTask');
  view: typeof import('@/lib/trailGuide')['guideView'];
};
/** Fresh modules over the same storage: what a relaunch looks like. */
const launch = (): Modules => {
  let modules!: Modules;
  jest.isolateModules(() => {
    modules = {
      hike: require('@/lib/activeHike'),
      runner: require('@/lib/trailGuideRunner'),
      task: require('@/lib/locationTask'),
      view: require('@/lib/trailGuide').guideView,
    };
  });
  return modules;
};
/* eslint-enable @typescript-eslint/no-require-imports */

const path = whitney.path as [number, number][];
const line = trailLine(path)!;
const route = { trailId: 'whitney', name: 'Mount Whitney Trail', path, profile: whitney.profile, loop: false, stops: [{ name: 'Mirror Lake', atM: 6600 }] };

let t = 0;
const wobble = (p: LonLat, n: number): LocationFix => {
  t += 10_000;
  return { longitude: p[0] + (Math.sin(n) * 5) / 89_000, latitude: p[1] + (Math.cos(n * 1.7) * 5) / 111_000, altitude: 2500, accuracy: 8, timestamp: t };
};
/** Along the trail from a to b metres, with a few metres of GPS wobble. */
function walk(a: number, b: number): LocationFix[] {
  const fixes: LocationFix[] = [];
  const dir = Math.sign(b - a);
  for (let m = a; (b - m) * dir >= 0; m += 12 * dir) fixes.push(wobble(pointAlong(line, m), m));
  return fixes;
}
/** Straight away from the trail at `m`, in whichever direction really leaves it: Whitney's switchbacks catch most others. */
function wander(m: number, far = 200): LocationFix[] {
  const from = pointAlong(line, m);
  const out = (deg: number, d: number): LonLat => [from[0] + (d * Math.sin(deg)) / 89_000, from[1] + (d * Math.cos(deg)) / 111_000];
  const angles = Array.from({ length: 36 }, (_, i) => (i * Math.PI) / 18);
  const best = angles.reduce((a, b) => (nearestOnLine(line, out(b, far)).offM > nearestOnLine(line, out(a, far)).offM ? b : a));
  expect(nearestOnLine(line, out(best, far)).offM).toBeGreaterThan(120);
  return Array.from({ length: Math.floor(far / 12) }, (_, i) => wobble(out(best, (i + 1) * 12), i));
}

/** Whitney's line is 5% shorter than its walk. */
const walked = (m: number) => (m * whitney.profile[whitney.profile.length - 1].distance_m) / line.lengthM;

const settle = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};
/** Through the same function iOS wakes up with the phone locked. */
async function deliver(task: Modules['task'], fixes: LocationFix[], batch = 5) {
  for (let i = 0; i < fixes.length; i += batch) {
    task.publishLocationObjects(
      fixes.slice(i, i + batch).map((f) => ({ timestamp: f.timestamp, coords: { ...f, altitudeAccuracy: null, heading: null, speed: null } })) as never,
    );
    await settle();
  }
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockSchedule.mockClear();
  mockDismiss.mockClear();
  t = Date.now();
});

it('follows a real walk up Whitney, warns once on a wrong turn, and survives a relaunch', async () => {
  const first = launch();
  const hike = (await first.hike.startHike('whitney'))!;
  await first.runner.startGuide(hike.startedAt, route, []);
  const up = walk(0, 3000);
  const wrongTurn = wander(3000);
  await deliver(first.task, up);
  let guide = first.runner.currentGuide()!;
  let view = first.view(guide.route, guide.state);
  expect(mockSchedule).not.toHaveBeenCalled();
  expect(view.left!.label).toBe('To the end of the trail');
  expect(Math.abs(view.left!.distanceM - walked(line.lengthM - 3000))).toBeLessThan(40);
  expect(view.next!.name).toBe('Mirror Lake');

  // The phone kills the app; the next fixes arrive in a new process with no screen.
  const second = launch();
  await deliver(second.task, wrongTurn);
  expect(mockSchedule).toHaveBeenCalledTimes(1);
  expect(mockSchedule.mock.calls[0][0]).toMatchObject({ trigger: null, content: { sound: true, title: expect.stringMatching(/^You’re \d+ ft off the trail$/) } });
  // Guiding cost the recording nothing: the same points as without it.
  const alone = [...up, ...wrongTurn].reduce(second.hike.applyFix, hike);
  expect((await second.hike.hydrateHike())!.points).toEqual(alone.points);

  await deliver(second.task, walk(3000, 4200));
  guide = second.runner.currentGuide()!;
  view = second.view(guide.route, guide.state);
  expect(view.status).toBe('on');
  expect(mockDismiss).toHaveBeenCalled();
  expect(mockSchedule).toHaveBeenCalledTimes(1);
  expect(Math.abs(view.left!.distanceM - walked(line.lengthM - 4200))).toBeLessThan(40);
});

it('gets all the way up and back without a false warning', async () => {
  const app = launch();
  const hike = (await app.hike.startHike('whitney'))!;
  await app.runner.startGuide(hike.startedAt, route, []);
  await deliver(app.task, [...walk(0, line.lengthM), ...walk(line.lengthM, 8000)], 200);
  const guide = app.runner.currentGuide()!;
  const view = app.view(guide.route, guide.state);
  expect(mockSchedule).not.toHaveBeenCalled();
  expect(view.left!.label).toBe('Back to the start');
  expect(Math.abs(view.left!.distanceM - walked(8000))).toBeLessThan(120);
}, 30_000);

it('does nothing for a hike without a guide, or after the hike ends', async () => {
  const app = launch();
  const hike = (await app.hike.startHike('whitney'))!;
  await deliver(app.task, walk(0, 100));
  expect(app.runner.currentGuide()).toBeNull();
  await app.runner.startGuide(hike.startedAt, route, []);
  await deliver(app.task, walk(100, 300));
  await app.hike.clearHike();
  const before = app.runner.currentGuide();
  await deliver(app.task, wander(300));
  expect(app.runner.currentGuide()).toBe(before);
  expect(mockSchedule).not.toHaveBeenCalled();
  await app.runner.stopGuide();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('catches up on earlier fixes without warning about them, and keeps its place when stops arrive', async () => {
  const app = launch();
  const hike = (await app.hike.startHike('whitney'))!;
  const early = [...walk(0, 600), ...wander(600)];
  await app.runner.startGuide(hike.startedAt, { ...route, stops: [] }, early);
  expect(app.runner.currentGuide()!.state.status).toBe('off');
  expect(mockSchedule).not.toHaveBeenCalled();
  const place = app.runner.currentGuide()!.state;
  await app.runner.startGuide(hike.startedAt, route, []);
  expect(app.runner.currentGuide()!.state).toBe(place);
  expect(app.runner.currentGuide()!.route.stops).toHaveLength(1);
});

it('says nothing while paused, wherever you go', async () => {
  const app = launch();
  const hike = (await app.hike.startHike('whitney'))!;
  await app.runner.startGuide(hike.startedAt, route, []);
  await deliver(app.task, walk(0, 600));
  await app.hike.pauseHike();
  await deliver(app.task, wander(600));
  expect(mockSchedule).not.toHaveBeenCalled();
  expect(app.runner.currentGuide()!.state.status).toBe('on');
});

it('stays silent once the hiker stops warnings, through a relaunch, until they turn them back on', async () => {
  const first = launch();
  const hike = (await first.hike.startHike('whitney'))!;
  await first.runner.startGuide(hike.startedAt, route, []);
  await deliver(first.task, walk(0, 3000));
  await first.runner.muteGuide(true);
  const second = launch();
  await deliver(second.task, wander(3000));
  expect(second.runner.currentGuide()).toMatchObject({ muted: true, state: { status: 'off' } });
  expect(mockSchedule).not.toHaveBeenCalled();
  await second.runner.muteGuide(false);
  await deliver(second.task, [...walk(3000, 3400), ...wander(3400)]);
  expect(mockSchedule).toHaveBeenCalledTimes(1);
});
