import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { distanceM } from '@/lib/catalogRoute';
import { knownPosition } from '@/lib/catalogRemote';

/** How long a search waits for a position before it runs without one. */
const CHECK_WAIT_MS = 1500;
/** How long "Near me" looks for the hiker. */
const FIND_WAIT_MS = 10_000;
/** A move this small doesn't search again. */
const SAME_PLACE_M = 1000;

/** The promise's value, or null when it takes too long. */
async function within<T>(ms: number, promise: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    timer = setTimeout(() => done(null), ms);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

export interface Here {
  /** [lon, lat], when the hiker allowed location. Held in memory only. */
  near: [number, number] | null;
  /** Still checking, just after the screen opened. */
  checking: boolean;
  /** Looking for the hiker after "Near me". */
  finding: boolean;
  /** "Near me" was allowed, but no position came. */
  lost: boolean;
  /** For "Near me": asks for location, or opens Settings when it was refused before. */
  findMe: () => Promise<void>;
}

/** Where the hiker is. Only `findMe` ever asks; the rest uses what is already allowed. */
export function useHere(): Here {
  const [near, setNear] = useState<[number, number] | null>(null);
  const [checking, setChecking] = useState(true);
  const [finding, setFinding] = useState(false);
  const [lost, setLost] = useState(false);
  const latest = useRef(0);

  const check = useCallback(async () => {
    const run = ++latest.current;
    const found = await knownPosition();
    if (run === latest.current) {
      setNear((was) => (was && found && distanceM(was, found) < SAME_PLACE_M ? was : found));
      if (found) setLost(false);
    }
    return found;
  }, []);

  useEffect(() => {
    let live = true;
    void within(CHECK_WAIT_MS, check()).then(() => {
      if (live) setChecking(false);
    });
    // Location may have been allowed, or turned off, in Settings.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      live = false;
      latest.current++;
      sub.remove();
    };
  }, [check]);

  const findMe = useCallback(async () => {
    const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!permission?.granted) {
      // Said no before: iOS won't ask again, so Settings is the only way.
      if (permission && !permission.canAskAgain) void Linking.openSettings();
      return;
    }
    setLost(false);
    setFinding(true);
    const found = await within(FIND_WAIT_MS, check());
    setFinding(false);
    setLost(!found);
  }, [check]);

  return { near, checking, finding, lost, findMe };
}
