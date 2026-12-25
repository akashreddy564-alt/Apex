/**
 * Following a trail while recording: distance and climb left, and whether
 * you've left it. One small state, stepped once per GPS fix, so it runs the
 * same with the screen locked and can be saved between launches. Pure.
 */
import { bearing, compassWord, matchNear, metresBetween, nearestOnLine, pointAlong, trailLine, type LonLat, type TrailLine, walkedPerMapped } from './trailLine.ts';

export interface GuideStop {
  name: string;
  atM: number;
}

export interface GuideRoute {
  trailId: string;
  name: string;
  path: LonLat[];
  profile: { distance_m: number; elevation_m: number }[];
  loop: boolean;
  stops: GuideStop[];
}

export interface GuideFix {
  longitude: number;
  latitude: number;
  accuracy: number | null;
  timestamp: number;
}

export interface GuideState {
  /** Waiting: not on the trail yet. On, or off after having been on. */
  status: 'waiting' | 'on' | 'off';
  /** Where you first joined, along the line. */
  joinedM: number | null;
  alongM: number;
  /** +1 toward the end of the line, -1 toward its start, 0 until you've clearly moved. */
  heading: -1 | 0 | 1;
  /** The point your heading is measured from: it follows you, and trails behind when you turn. */
  turnM: number;
  /** Loops: ground covered around it, signed. */
  roundM: number;
  offM: number;
  back: LonLat | null;
  last: { at: LonLat; t: number } | null;
  /** Consecutive fixes that disagree with `status`, and when the first came. */
  streak: number;
  streakSince: number;
}

export type GuideEvent = 'left' | 'returned' | null;

/** Fixes worse than this say nothing about being on a trail. */
const ACCURACY_MAX_M = 35;
/** Lines are simplified by 6 m or more and OSM is off by a few more, so stay well clear of that. */
const LEFT_M = 40;
const BACK_M = 25;
const LEFT_FIXES = 3;
const LEFT_MS = 15_000;
/** Just past the limit could still be the GPS, so it has to last. */
const LEFT_NEAR_MS = 40_000;
/** A phone's own accuracy figure is too hopeful under cliffs and trees, so a warning needs twice that. */
const DOUBT = 2;
/** The car, a viewpoint past the end, the path in to a loop: this near where a trail starts, ends or was joined, being off it is normal. */
const END_M = 250;
const JOIN_FIXES = 2;
const TURN_M = 60;
/** No fixes for this long (paused, or no signal): an old streak doesn't count. */
const STALE_MS = 3 * 60_000;
const BRISK_MPS = 2.5;

export const freshGuide = (): GuideState => ({
  status: 'waiting',
  joinedM: null,
  alongM: 0,
  heading: 0,
  turnM: 0,
  roundM: 0,
  offM: 0,
  back: null,
  last: null,
  streak: 0,
  streakSince: 0,
});

const lines = new WeakMap<GuideRoute, TrailLine | null>();
export function guideLine(route: GuideRoute): TrailLine | null {
  if (!lines.has(route)) lines.set(route, trailLine(route.path));
  return lines.get(route) ?? null;
}

function moveAlong(state: GuideState, line: TrailLine, toM: number, loop: boolean): GuideState {
  let step = toM - state.alongM;
  if (loop && Math.abs(step) > line.lengthM / 2) step -= Math.sign(step) * line.lengthM;
  const roundM = state.roundM + step;
  // Heading is judged on ground covered, which for a loop runs on past its joint.
  const here = loop ? roundM : toM;
  let { heading, turnM } = state;
  if (heading === 0) {
    if (Math.abs(here - turnM) >= TURN_M) {
      heading = here > turnM ? 1 : -1;
      turnM = here;
    }
  } else if ((here - turnM) * heading > 0) {
    turnM = here;
  } else if ((turnM - here) * heading >= TURN_M) {
    heading = heading === 1 ? -1 : 1;
    turnM = here;
  }
  return { ...state, alongM: toM, roundM, heading, turnM };
}

export function stepGuide(state: GuideState, route: GuideRoute, fix: GuideFix): { state: GuideState; event: GuideEvent } {
  const line = guideLine(route);
  const usable = fix.accuracy == null || fix.accuracy <= ACCURACY_MAX_M;
  if (!line || !usable || (state.last && fix.timestamp <= state.last.t)) return { state, event: null };
  const p: LonLat = [fix.longitude, fix.latitude];
  // Anywhere on the line counts as on the trail, even a leg you skipped to.
  const nearest = nearestOnLine(line, p);
  const sure = nearest.offM - (fix.accuracy ?? 10);
  const surelyOff = nearest.offM - (fix.accuracy ?? 10) * DOUBT;
  const gap = state.last ? fix.timestamp - state.last.t : 0;
  const moved = state.last ? metresBetween(state.last.at, p) : 0;
  let next: GuideState = { ...state, offM: nearest.offM, back: nearest.point, last: { at: p, t: fix.timestamp } };
  if (gap > STALE_MS) next.streak = 0;
  const count = (agrees: boolean) => {
    if (!agrees) next.streak = 0;
    else {
      if (next.streak === 0) next.streakSince = fix.timestamp;
      next.streak += 1;
    }
  };

  if (state.status === 'waiting') {
    count(nearest.offM <= BACK_M);
    if (next.streak < JOIN_FIXES) return { state: next, event: null };
    next = {
      ...next,
      status: 'on',
      joinedM: nearest.alongM,
      alongM: nearest.alongM,
      turnM: route.loop ? 0 : nearest.alongM,
      roundM: 0,
      streak: 0,
    };
    return { state: next, event: null };
  }

  if (state.status === 'off') {
    count(nearest.offM <= BACK_M);
    if (next.streak < JOIN_FIXES) return { state: next, event: null };
    next = { ...moveAlong(next, line, nearest.alongM, route.loop), status: 'on', streak: 0 };
    return { state: next, event: 'returned' };
  }

  // Straight to the end, not along the line: a trail can curl back past its own parking lot.
  const atEnd = [0, line.lengthM, state.joinedM ?? 0].some((endM) => metresBetween(p, pointAlong(line, endM)) <= END_M);
  count(!atEnd && surelyOff > LEFT_M);
  if (next.streak >= LEFT_FIXES && fix.timestamp - next.streakSince >= (surelyOff > 2 * LEFT_M ? LEFT_MS : LEFT_NEAR_MS)) {
    return { state: { ...next, status: 'off', streak: 0 }, event: 'left' };
  }
  // Not clearly on the line: keep your place rather than guess.
  if (sure > LEFT_M) return { state: next, event: null };
  const reach = moved * 1.5 + 40 + Math.min(gap / 1000, 600) * (gap > STALE_MS ? BRISK_MPS : 0);
  const close = matchNear(line, p, state.alongM, reach, route.loop);
  // You cut across to another part of the trail: your old place is now clearly wrong, so take the real one.
  const match = close.offM - (fix.accuracy ?? 10) > LEFT_M ? nearest : close;
  return { state: moveAlong(next, line, match.alongM, route.loop), event: null };
}

export interface GuideView {
  status: GuideState['status'];
  /** Null until it's known which way you're walking. */
  left: { label: string; distanceM: number; climbM: number | null } | null;
  next: { name: string; distanceM: number; climbM: number | null } | null;
  /** Set only while off the trail. */
  off: { distanceM: number; toward: string } | null;
  /** Set until you first reach the trail: how far it is, and which way. */
  toTrail: { distanceM: number; toward: string } | null;
}

/** Climb between two places on the line, in the direction walked. */
export function climbBetween(route: GuideRoute, line: TrailLine, fromM: number, toM: number): number | null {
  const profile = route.profile;
  const end = profile[profile.length - 1]?.distance_m ?? 0;
  if (profile.length < 2 || !(end > 0)) return null;
  const scale = end / line.lengthM;
  const heightAt = (m: number): number => {
    let i = 1;
    while (i < profile.length - 1 && profile[i].distance_m < m) i++;
    const [a, b] = [profile[i - 1], profile[i]];
    const span = b.distance_m - a.distance_m;
    const t = span > 0 ? Math.max(0, Math.min(1, (m - a.distance_m) / span)) : 1;
    return a.elevation_m + (b.elevation_m - a.elevation_m) * t;
  };
  const [lo, hi] = [Math.min(fromM, toM) * scale, Math.max(fromM, toM) * scale];
  const heights = [heightAt(lo), ...profile.filter((p) => p.distance_m > lo && p.distance_m < hi).map((p) => p.elevation_m), heightAt(hi)];
  if (toM < fromM) heights.reverse();
  let climb = 0;
  for (let i = 1; i < heights.length; i++) climb += Math.max(0, heights[i] - heights[i - 1]);
  return climb;
}

/** Joined within this of an end, that end is where you started. */
const TRAILHEAD_M = 500;
/** A stop you're standing at isn't next. */
const AT_STOP_M = 40;

export function guideView(route: GuideRoute, state: GuideState): GuideView {
  const line = guideLine(route);
  const none: GuideView = { status: state.status, left: null, next: null, off: null, toTrail: null };
  if (!line) return none;
  const toward = state.back && state.last ? compassWord(bearing(state.last.at, state.back)) : '';
  if (state.status === 'waiting') return state.last && state.offM > BACK_M ? { ...none, toTrail: { distanceM: state.offM, toward } } : none;
  if (state.status === 'off') {
    return { ...none, off: { distanceM: state.offM, toward } };
  }
  if (state.heading === 0) return none;
  const scale = walkedPerMapped(route.profile, line);
  if (route.loop) {
    const left = line.lengthM - Math.abs(state.roundM);
    // Climb depends on the way round and where you joined, so only the distance is given.
    return left > 0 ? { ...none, left: { label: 'Back to where you started', distanceM: left * scale, climbM: null } } : none;
  }
  const up = state.heading === 1;
  const goalM = up ? line.lengthM : 0;
  const joined = state.joinedM ?? 0;
  const homeM = joined <= TRAILHEAD_M ? 0 : line.lengthM - joined <= TRAILHEAD_M ? line.lengthM : null;
  const ahead = route.stops
    .filter((stop) => (stop.atM - state.alongM) * state.heading > AT_STOP_M)
    .sort((a, b) => (a.atM - b.atM) * state.heading)[0];
  // The summit the trail ends on: one line, with its name.
  const goal = goalM !== homeM && ahead && Math.abs(ahead.atM - goalM) <= AT_STOP_M ? ahead : null;
  return {
    ...none,
    left: {
      label: goal ? `To ${goal.name}` : goalM === homeM ? 'Back to the start' : 'To the end of the trail',
      distanceM: Math.abs(goalM - state.alongM) * scale,
      climbM: climbBetween(route, line, state.alongM, goalM),
    },
    next: ahead && !goal
      ? {
          name: ahead.name,
          distanceM: Math.abs(ahead.atM - state.alongM) * scale,
          climbM: climbBetween(route, line, state.alongM, ahead.atM),
        }
      : null,
  };
}
