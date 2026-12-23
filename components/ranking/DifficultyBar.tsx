import { Pressable, Text, View } from 'react-native';

import { haptics } from '@/components/motion';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { DIFFICULTY_LABELS } from '@/lib/difficulty';
import { difficultyRamp, fonts } from '@/theme/tokens';

/**
 * How hard it was, as the site's segmented pill: five steps from forest green
 * to red-brown, filled up to the pick, which is ringed in ink. Tap a step to
 * pick it (tap it again to clear); only the picked step's name shows, so long
 * names never wrap.
 */
const PILL = 10;
export function DifficultyBar({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const c = useColors();
  const ramp = difficultyRamp[useResolvedAppearance()];
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>HOW HARD WAS IT?</Text>
        <Text style={{ color: value ? ramp[value - 1] : c.fgFaint, fontFamily: fonts.uiSemibold, fontSize: 13 }}>
          {value ? DIFFICULTY_LABELS[value - 1] : 'Optional'}
        </Text>
      </View>
      <View accessibilityRole="adjustable" accessibilityLabel="Difficulty" style={{ flexDirection: 'row', gap: 3 }}>
        {DIFFICULTY_LABELS.map((label, i) => {
          const step = i + 1;
          const on = value != null && step <= value;
          const picked = value === step;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              accessibilityLabel={label}
              onPress={() => {
                haptics.select();
                onChange(picked ? null : step);
              }}
              // A 44 pt tall target around a thin bar.
              style={{ flex: 1, height: 44, justifyContent: 'center' }}
            >
              <View
                style={{
                  borderWidth: 2,
                  borderColor: picked ? c.fg : 'transparent',
                  borderRadius: 4,
                  padding: 1,
                  marginVertical: -3,
                }}
              >
                <View
                  style={{
                    height: PILL,
                    backgroundColor: on ? ramp[i] : c.raised,
                    borderTopLeftRadius: i === 0 ? PILL / 2 : 0,
                    borderBottomLeftRadius: i === 0 ? PILL / 2 : 0,
                    borderTopRightRadius: i === 4 ? PILL / 2 : 0,
                    borderBottomRightRadius: i === 4 ? PILL / 2 : 0,
                  }}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Easy</Text>
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Very strenuous</Text>
      </View>
    </View>
  );
}
