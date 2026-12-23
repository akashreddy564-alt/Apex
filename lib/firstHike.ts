import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { newId } from '@/lib/geo';
import { supabase } from '@/lib/supabase';
import { useTrailCache } from '@/stores/trailCache';

/**
 * Where new hikers stop on the way to their first ranked hike. Five steps, each
 * counted once per install under a random id made here: no account, trail or
 * place goes with it, and the server keeps only the day (migration 058).
 * Installs from before this, or with hikes already on them, are never counted.
 */
export const FIRST_HIKE_STEPS = ['opened', 'setup_done', 'log_started', 'hike_saved', 'hike_ranked'] as const;
export type FirstHikeStep = (typeof FIRST_HIKE_STEPS)[number];

const KEY = 'apex-first-hike';

interface Saved {
  install: string;
  done: FirstHikeStep[];
  sent: FirstHikeStep[];
}

/** Only real installs: not a computer running the app, and not the web copy. */
const counting = () => !__DEV__ && Platform.OS !== 'web';

async function read(): Promise<Saved | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
    if (!saved || typeof saved.install !== 'string') return null;
    const known = (list: unknown) => FIRST_HIKE_STEPS.filter((step) => Array.isArray(list) && list.includes(step));
    return { install: saved.install, done: known(saved.done), sent: known(saved.sent) };
  } catch {
    return null;
  }
}

// One change at a time, so two steps close together can't overwrite each other.
let chain: Promise<void> = Promise.resolve();
function inTurn(work: () => Promise<void>): Promise<void> {
  chain = chain.then(work).catch(() => undefined);
  return chain;
}

async function send(saved: Saved): Promise<void> {
  if (!supabase) return;
  let { sent } = saved;
  for (const step of saved.done) {
    if (sent.includes(step)) continue;
    const { data, error } = await supabase.rpc('count_first_hike_step', { p_install: saved.install, p_step: step });
    // Offline, or the server isn't ready for it: it waits for the next launch.
    if (error || data !== true) return;
    sent = [...sent, step];
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...saved, sent }));
  }
}

const cacheLoaded = () =>
  new Promise<void>((resolve) => {
    if (useTrailCache.persist.hasHydrated()) resolve();
    else useTrailCache.persist.onFinishHydration(() => resolve());
  });

/** Setup is on screen for the first time. Starts the count for a new install. */
export function countFirstOpen(): Promise<void> {
  if (!counting()) return Promise.resolve();
  return inTurn(async () => {
    if (await read()) return;
    // An older install that never saw setup has hikes; it isn't new.
    await cacheLoaded();
    if (useTrailCache.getState().logs.length > 0) return;
    const saved: Saved = { install: newId(), done: ['opened'], sent: [] };
    await AsyncStorage.setItem(KEY, JSON.stringify(saved));
    await send(saved);
  });
}

/** Counts a step the first time it happens. Does nothing on an install that isn't being counted. */
export function countStep(step: FirstHikeStep): Promise<void> {
  if (!counting()) return Promise.resolve();
  return inTurn(async () => {
    const saved = await read();
    if (!saved || saved.done.includes(step)) return;
    const next = { ...saved, done: [...saved.done, step] };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    await send(next);
  });
}

/** On launch: steps that couldn't be sent before. */
export function sendWaitingSteps(): Promise<void> {
  if (!counting()) return Promise.resolve();
  return inTurn(async () => {
    const saved = await read();
    if (saved) await send(saved);
  });
}
