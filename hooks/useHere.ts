import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { distanceM } from '@/lib/catalogRoute';
import { knownPosition } from '@/lib/catalogRemote';
import { within } from '@/lib/within';

/** How long a screen waits for a position before it goes on without one. */
const CHECK_WAIT_MS = 1500;
/** How long it looks for the hiker before saying it can't find them. */
const FIND_WAIT_MS = 10_000;
/** A move this small isn't a new position. */
const SAME_PLACE_M = 1000;

type Point = [number, number];

export interface Here {
  /** [lon, lat], when the hiker allowed location. Held in memory only. */
  near: Point | null;
  /** Just opened: location may still turn up in a moment. */
  checking: boolean;
  /** Location is allowed, and a position is on its way. */
  finding: boolean;
  /** Location is allowed, but no position came. */
  lost: boolean;
  /** The position came after the wait, unasked: a list already on screen should stay. */
  late: boolean;
  /** For "Near me": asks for location, or opens Settings when it was refused before. */
  findMe: () => Promise<void>;
  /** Looks again without asking, for a screen that comes back into view. */
  recheck: () => void;
}

interface HereOptions {
  /** Looks again when the app comes back. Off for a screen that does so itself, with `recheck`. */
  watchApp?: boolean;
}

/**
 * Where the hiker is. Only `findMe` ever asks; the rest uses what is already
 * allowed. Checks again when the app comes back, so allowing location in
 * Settings, or turning it off, is noticed.
 */
export function useHere({ watchApp = true }: HereOptions = {}): Here {
  const [near, setNear] = useState<Point | null>(null);
  const [checking, setChecking] = useState(true);
  const [finding, setFinding] = useState(false);
  const [lost, setLost] = useState(false);
  const [late, setLate] = useState(false);
  const latest = useRef(0);
  const position = useRef<Point | null>(null);
  const opening = useRef(true);
  /** Whether location was allowed at the last look. */
  const allowed = useRef<boolean | null>(null);
  /** Allowed since the last look that saw it refused, and no position yet. Outlives a look that another one replaces. */
  const justAllowed = useRef(false);
  /** "Near me" is at work; its own look must not be replaced. */
  const asking = useRef(false);

  const look = useCallback(async (asked: boolean) => {
    const run = ++latest.current;
    const current = () => run === latest.current;
    const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (!current()) return;
    if (!permission) {
      setFinding(false);
      return;
    }
    if (allowed.current === false && permission.granted) justAllowed.current = true;
    allowed.current = permission.granted;
    if (!permission.granted) {
      justAllowed.current = false;
      position.current = null;
      setNear(null);
      setFinding(false);
      setLost(false);
      return;
    }

    // Tapped, so a position held back until now can show.
    if (asked && position.current) setLate(false);

    const arrive = (found: Point, expected: boolean) => {
      const was = position.current;
      if (!was || distanceM(was, found) >= SAME_PLACE_M) position.current = found;
      if (expected) setLate(false);
      else if (!was) setLate(true);
      justAllowed.current = false;
      setNear(position.current);
      setFinding(false);
      setLost(false);
    };
    setFinding(true);
    setLost(false);
    const answer = knownPosition();
    const found = await within(FIND_WAIT_MS, answer);
    if (!current()) return;
    if (found) {
      arrive(found, asked || justAllowed.current || opening.current);
      return;
    }
    // The last position, if there is one, is still the best guess.
    setFinding(false);
    setLost(position.current === null);
    void answer.then((slow) => {
      if (slow && current()) arrive(slow, asked || justAllowed.current);
    });
  }, []);

  const recheck = useCallback(() => {
    // The first look is already under way; a second would cut it short.
    if (!asking.current && !opening.current) void look(false);
  }, [look]);

  useEffect(() => {
    let live = true;
    void within(CHECK_WAIT_MS, look(false)).then(() => {
      if (!live) return;
      opening.current = false;
      setChecking(false);
    });
    return () => {
      live = false;
      latest.current++;
    };
  }, [look]);

  useEffect(() => {
    if (!watchApp) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') recheck();
    });
    return () => sub.remove();
  }, [watchApp, recheck]);

  const findMe = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      // Read first: right after a first "Don't Allow", iOS also says it can't ask again.
      const before = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (before && !before.granted && !before.canAskAgain) {
        void Linking.openSettings();
        return;
      }
      const answer = before?.granted ? before : await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (answer?.granted) await look(true);
    } finally {
      asking.current = false;
    }
  }, [look]);

  return { near, checking, finding, lost, late, findMe, recheck };
}
