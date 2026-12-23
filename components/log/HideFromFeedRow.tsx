import { Switch, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/** Only the post: streaks, boards and your stats still count the hike. */
export function HideFromFeedRow({ hidden, onChange }: { hidden: boolean; onChange: (next: boolean) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.raised }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Hide from feed</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
          Friends won’t see a post. It still counts toward your stats.
        </Text>
      </View>
      <Switch accessibilityLabel="Hide from feed" value={hidden} onValueChange={onChange} trackColor={{ true: c.accent, false: c.raised }} />
    </View>
  );
}
