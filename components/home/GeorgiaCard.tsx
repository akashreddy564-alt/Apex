import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { useGeorgia } from '@/stores/georgiaStore';
import { cardStyle, fonts } from '@/theme/tokens';

/** The list made on hikeapex.com/georgia, until it's added or dismissed. It outlasts setup and sign-in. */
export function GeorgiaCard() {
  const c = useColors();
  const router = useRouter();
  const list = useGeorgia((s) => s.list);
  const clear = useGeorgia((s) => s.clearList);
  if (!list) return null;
  const count = list.ranked.length + list.rest.length;
  return (
    <View style={[cardStyle(c), { marginHorizontal: 16, marginTop: 18, padding: 18 }]}>
      <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.display, fontSize: 19, paddingRight: 32 }}>
        Your Georgia list is here
      </Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 4, marginBottom: 14 }}>
        {count === 1 ? 'One hike' : `${count} hikes`}, in the order you gave them.
      </Text>
      <PrimaryButton tone="ink" label="Add to my rankings" onPress={() => router.push('/georgia')} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss your Georgia list"
        onPress={clear}
        hitSlop={12}
        style={{ position: 'absolute', top: 16, right: 16 }}
      >
        <X size={18} strokeWidth={2} color={c.fgFaint} />
      </Pressable>
    </View>
  );
}
