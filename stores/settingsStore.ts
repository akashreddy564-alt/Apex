import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { parseSettings, type Appearance, type ScoreStyle, type Settings } from '@/lib/appearance';

interface SettingsState extends Settings {
  setAppearance: (appearance: Appearance) => void;
  setScoreStyle: (scoreStyle: ScoreStyle) => void;
  setTrailGuide: (on: boolean) => void;
}

/** Personal display settings. They change only how this phone shows things. */
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...parseSettings(undefined),
      setAppearance: (appearance) => set({ appearance }),
      setScoreStyle: (scoreStyle) => set({ scoreStyle }),
      setTrailGuide: (trailGuide) => set({ trailGuide }),
    }),
    {
      name: 'apex-settings',
      version: 3,
      // v2: light is the default. Installs still on the old 'system' default move to light once.
      // v3: the trail guide is on by default. Before that, "off" was saved for people who never chose it.
      migrate: (persisted, version) => {
        const saved = { ...((persisted ?? {}) as Record<string, unknown>) };
        if (version < 3) delete saved.trailGuide;
        return version < 2 && saved.appearance === 'system' ? { ...saved, appearance: 'light' } : saved;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ appearance: state.appearance, scoreStyle: state.scoreStyle, trailGuide: state.trailGuide }),
      merge: (persisted, current) => ({ ...current, ...parseSettings(persisted) }),
    },
  ),
);
