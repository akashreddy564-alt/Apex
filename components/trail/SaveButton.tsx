import { Bookmark } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { useSavedTrails } from '@/stores/savedTrailsStore';

/** A bookmark: saves the trail for later, or takes it off the list. 44 points to touch, whatever its size. */
export function SaveButton({ trailId, name, region, size = 21, style }: { trailId: string; name: string; region: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const saved = useSavedTrails((s) => s.saved.some((row) => row.trailId === trailId));
  const toggle = useSavedTrails((s) => s.toggle);
  return (
    <PressScale
      to={0.85}
      haptic={false}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={saved ? `Remove ${name} from saved` : `Save ${name} for later`}
      onPress={() => {
        if (saved) haptics.select();
        else haptics.success();
        toggle({ trailId, name, region });
      }}
      style={[{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <Bookmark size={size} strokeWidth={1.8} color={saved ? c.accent : c.fg2} fill={saved ? c.accent : 'transparent'} />
    </PressScale>
  );
}
