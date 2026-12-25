/**
 * Keeps the on-trail guide going for the hike being recorded. Fed by the
 * recorder's own location updates (lib/locationTask), not by a screen, so an
 * off-trail warning still fires with the phone locked. The route is saved
 * apart from the hike, which is rewritten on every fix.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { hydrateHike, type LocationFix } from '@/lib/activeHike';
import { clearOffTrail, notifyOffTrail } from '@/lib/offTrailNotice';
import { freshGuide, guideView, stepGuide, type GuideRoute, type GuideState } from '@/lib/trailGuide';

/** The route is written once per hike; the small state, with every fix. */
const ROUTE_KEY = 'apex-trail-guide-route';
const STATE_KEY = 'apex-trail-guide-state';

interface Guide {
  /** The hike it belongs to: a new recording never picks up an old one's place. */
  startedAt: number;
  route: GuideRoute;
  state: GuideState;
  /** The hiker left the trail on purpose: no more off-trail warnings on this hike. */
  muted?: boolean;
}

let guide: Guide | null | undefined;
let chain: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

function serial(work: () => Promise<void>): Promise<void> {
  const run = chain.then(work, work);
  chain = run.catch(() => undefined);
  return run.catch(() => undefined);
}

async function save(next: Guide | null): Promise<void> {
  const before = guide;
  guide = next;
  listeners.forEach((listener) => listener());
  if (!next) {
    await AsyncStorage.multiRemove([ROUTE_KEY, STATE_KEY]);
    return;
  }
  const { startedAt, route, state, muted } = next;
  if (before?.route !== route) await AsyncStorage.setItem(ROUTE_KEY, JSON.stringify({ startedAt, route }));
  await AsyncStorage.setItem(STATE_KEY, JSON.stringify({ startedAt, state, muted }));
}

async function load(): Promise<void> {
  if (guide !== undefined) return;
  try {
    const [route, state] = await Promise.all(
      [ROUTE_KEY, STATE_KEY].map(async (key) => JSON.parse((await AsyncStorage.getItem(key)) ?? 'null') as Partial<Guide> | null),
    );
    guide =
      route?.startedAt != null && Array.isArray(route.route?.path) && state?.state && state.startedAt === route.startedAt
        ? { startedAt: route.startedAt, route: route.route, state: state.state, muted: state.muted === true }
        : null;
  } catch {
    guide = null;
  }
}

export function subscribeGuide(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The same object until something changes, as React's store hook needs. */
export const currentGuide = (): Guide | null => guide ?? null;

/** Starts guiding a hike, or picks up where it was after a relaunch. */
export function startGuide(startedAt: number, route: GuideRoute, points: readonly LocationFix[]): Promise<void> {
  return serial(async () => {
    await load();
    if (guide && guide.startedAt === startedAt && guide.route.trailId === route.trailId) {
      // Stops can arrive after the start; your place on the trail stays.
      if (route.stops.length > guide.route.stops.length) await save({ ...guide, route });
      return;
    }
    // Catch up on fixes that came first. Old news, so no warnings.
    let state = freshGuide();
    for (const fix of points) state = stepGuide(state, route, fix).state;
    await save({ startedAt, route, state });
  });
}

export function stopGuide(): Promise<void> {
  return serial(async () => {
    await load();
    if (!guide) return;
    await save(null);
    void clearOffTrail();
  });
}

/** Turns off-trail warnings off, or back on, for the hike being recorded. */
export function muteGuide(muted: boolean): Promise<void> {
  return serial(async () => {
    await load();
    if (!guide || (guide.muted ?? false) === muted) return;
    await save({ ...guide, muted });
    if (muted) await clearOffTrail();
  });
}

export function guideFixes(fixes: readonly LocationFix[]): Promise<void> {
  return serial(async () => {
    await load();
    if (!guide || fixes.length === 0) return;
    const hike = await hydrateHike();
    // The hike ended or changed while a fix was on its way.
    if (!hike || hike.startedAt !== guide.startedAt) return;
    if (hike.pausedAt != null) return;
    const { route } = guide;
    let { state } = guide;
    let last: 'left' | 'returned' | null = null;
    for (const fix of fixes) {
      const out = stepGuide(state, route, fix);
      state = out.state;
      last = out.event ?? last;
    }
    if (state === guide.state) return;
    await save({ ...guide, state });
    // Only how it stands now: a batch can hold both a departure and a return.
    if (last === 'left') {
      const { off } = guideView(route, state);
      if (off && !guide.muted) await notifyOffTrail(route.name, off);
    } else if (last === 'returned') {
      await clearOffTrail();
    }
  });
}
