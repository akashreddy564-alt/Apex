import { useColorScheme } from 'react-native';

import { resolveAppearance, type ResolvedAppearance } from '@/lib/appearance';
import { useSettings } from '@/stores/settingsStore';
import { palettes, type Palette } from '@/theme/tokens';

/** The resolved `'dark' | 'light'` appearance (follows the OS when set to `'system'`). */
export function useResolvedAppearance(): ResolvedAppearance {
  const appearance = useSettings((s) => s.appearance);
  const system = useColorScheme();
  return resolveAppearance(appearance, system);
}

/** The palette for the current appearance. Components repaint when it changes. */
export function useColors(): Palette {
  return palettes[useResolvedAppearance()];
}
