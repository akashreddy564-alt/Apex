import { MapPin } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { ContourLoader, PressScale } from '@/components/motion';
import { Note } from '@/components/search/SectionTitle';
import { useColors } from '@/hooks/useColors';
import type { Here } from '@/hooks/useHere';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

interface PillButtonProps {
  label: string;
  onPress: () => void;
  pin?: boolean;
  busy?: boolean;
}

/** The tinted pill of Home's "Near me", tall enough to tap. */
export function PillButton({ label, onPress, pin, busy = false }: PillButtonProps) {
  const c = useColors();
  return (
    <PressScale
      to={0.96}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        minHeight: 44,
        marginTop: 12,
        paddingHorizontal: 16,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: withAlpha(c.climb, 0.25),
        // Lighter than Home's tint: the label needs 4.5:1 on light paper.
        backgroundColor: withAlpha(c.climb, 0.08),
      }}
    >
      {/* Same size either way, so the pill doesn't change width. */}
      {pin || busy ? (
        <View style={{ width: 20, alignItems: 'center' }}>
          {busy ? <ContourLoader size="sm" color={c.climb} /> : <MapPin size={16} strokeWidth={2.2} color={c.climb} />}
        </View>
      ) : null}
      <Text style={{ color: c.climb, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{label}</Text>
    </PressScale>
  );
}

/** "Near me": the only thing on this screen that asks for location. */
export function NearMeButton({ here, onPress = here.findMe }: { here: Here; onPress?: () => void }) {
  return (
    <>
      <PillButton label="Near me" pin busy={here.finding} onPress={() => void onPress()} />
      {here.lost ? <Note>Couldn’t find your location. Try again.</Note> : null}
    </>
  );
}
