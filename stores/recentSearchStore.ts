import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { cutText } from '@/lib/cutText';

const KEY = 'apex-recent-searches';
const MAX_ITEMS = 8;
const MIN_LENGTH = 3;
const MAX_LENGTH = 60;

/** Tidy text for the list, or null when it is too short to keep. */
function tidy(text: string): string | null {
  const t = cutText(text.trim().replace(/\s+/g, ' '), MAX_LENGTH).trim();
  return t.length >= MIN_LENGTH ? t : null;
}

/** What was saved, or empty if any of it is not text we would have saved. */
function parseItems(persisted: unknown): string[] {
  const items = persisted && typeof persisted === 'object' ? (persisted as { items?: unknown }).items : undefined;
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return [];
  if (!items.every((i) => typeof i === 'string' && tidy(i) === i)) return [];
  return items as string[];
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Newest first, each text once, at most 8. */
const newestFirst = (newer: string[], older: string[]) =>
  [...newer, ...older.filter((o) => !newer.some((n) => same(n, o)))].slice(0, MAX_ITEMS);

interface RecentSearchState {
  items: string[];
  add: (text: string) => void;
  remove: (text: string) => void;
  clear: () => void;
}

// Set when the store is wiped before the saved items have loaded, so the
// slow load cannot bring the old account's searches back.
let wiped = false;
// Set when something was searched before the saved items loaded: the two lists
// are joined, and the joined one still has to be saved.
let joined = false;

/** Text people searched for, newest first. On this phone only: no places, coordinates or dates. */
export const useRecentSearches = create<RecentSearchState>()(
  persist(
    (set) => ({
      items: [],
      add: (text) => {
        const t = tidy(text);
        if (!t) return;
        set((s) => ({ items: newestFirst([t], s.items) }));
      },
      remove: (text) => {
        const t = tidy(text);
        if (t) set((s) => ({ items: s.items.filter((i) => !same(i, t)) }));
      },
      clear: () => set({ items: [] }),
    }),
    {
      name: KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items }),
      onRehydrateStorage: () => (state) => {
        wiped = false;
        if (joined && state) useRecentSearches.setState({ items: state.items });
        joined = false;
      },
      merge: (persisted, current) => {
        if (wiped) return current;
        joined = current.items.length > 0;
        return { ...current, items: newestFirst(current.items, parseItems(persisted)) };
      },
    },
  ),
);

/** Signing out: forget everything, in memory and on disk, even if loading is still under way. */
export function wipeRecentSearches(): void {
  if (!useRecentSearches.persist.hasHydrated()) wiped = true;
  useRecentSearches.setState({ items: [] });
  // If this fails, the empty list written above is what's left on disk.
  AsyncStorage.removeItem(KEY).catch(() => {});
}
