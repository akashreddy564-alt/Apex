import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/** A short panel from the bottom of the screen: a title, a line or two, then choices. A tap outside closes it. */
export function BottomPanel({ title, note, open, onClose, children }: { title: string; note?: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
        <View accessibilityViewIsModal style={{ maxHeight: '88%', backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 18, paddingBottom: insets.bottom + 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20 }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 24, lineHeight: 28 }}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={{ minHeight: 28, justifyContent: 'center' }}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>Cancel</Text>
            </Pressable>
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, gap: 12 }}>
            {note ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>{note}</Text> : null}
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** One choice: what it is, and what it does. */
export function PanelRow({ title, detail, onPress, accent = false }: { title: string; detail: string; onPress: () => void; accent?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 60, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, backgroundColor: accent ? c.accent : c.surface, borderWidth: 1, borderColor: accent ? c.accent : c.border, opacity: pressed ? 0.75 : 1 })}
    >
      <Text style={{ color: accent ? c.onAccent : c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{title}</Text>
      <Text style={{ marginTop: 2, color: accent ? c.onAccent : c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 }}>{detail}</Text>
    </Pressable>
  );
}
