import { Text, View } from 'react-native';

import { PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { formatRidgeTime, paceBand, paceLabel, type WeekMark } from '@/lib/ridge/stats';
import { fonts, numericStyle } from '@/theme/tokens';

import { RIDGE_SAGE } from './RidgeBoard';

const INK = '#141614';

/**
 * The postcard after a finish. The five marks are pace against par, drawn
 * here as squares. The share sheet is the only place they become emoji, and
 * neither place shows the route.
 */
export function RidgeResult({
  seconds,
  par,
  best,
  streak,
  maxStreak,
  solved,
  marks,
  sharing,
  shareLabel,
  shareNote,
  onShare,
  onReplay,
}: {
  seconds: number;
  par: number;
  best: number | null;
  streak: number;
  maxStreak: number;
  solved: number;
  marks: readonly WeekMark[];
  sharing: boolean;
  shareLabel: string;
  shareNote: string | null;
  onShare: () => void;
  onReplay: () => void;
}) {
  const c = useColors();
  const band = paceBand(seconds, par);
  const label = paceLabel(seconds, par);
  const beat = best != null && seconds > best;
  const statLabel = { color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 } as const;
  const statValue = { color: c.fg, fontSize: 22, marginTop: 4, ...numericStyle('semibold') } as const;

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 18 }}>
      <View>
        <Text style={statLabel}>TIME</Text>
        <Text
          accessibilityRole="header"
          style={{ color: band >= 4 ? RIDGE_SAGE : c.fg, fontSize: 56, letterSpacing: -1, marginTop: 2, ...numericStyle('semibold') }}
        >
          {formatRidgeTime(seconds)}
        </Text>
        <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 16, marginTop: 2 }}>{label}</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
          {beat && best != null ? `Best ${formatRidgeTime(best)}` : `Par ${formatRidgeTime(par)}`}
        </Text>
      </View>

      <View accessibilityLabel={`${band} of 5`} style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: 5 }, (_, index) => {
          const on = index < band;
          return (
            <View
              key={index}
              style={{
                width: 22,
                height: 22,
                borderRadius: 4,
                backgroundColor: on ? RIDGE_SAGE : 'transparent',
                borderWidth: 1,
                borderColor: on ? RIDGE_SAGE : c.border,
              }}
            />
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.border, paddingTop: 14 }}>
        <View style={{ flex: 1 }}>
          <Text style={statLabel}>SOLVED</Text>
          <Text style={statValue}>{solved}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={statLabel}>STREAK</Text>
          <Text style={statValue}>{streak}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={statLabel}>LONGEST</Text>
          <Text style={statValue}>{maxStreak}</Text>
        </View>
      </View>

      <View accessibilityLabel="This week" style={{ flexDirection: 'row', gap: 6 }}>
        {marks.map((mark, index) => (
          <View key={index} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Text style={{ color: c.fgFaint, fontFamily: fonts.mono, fontSize: 10 }}>{mark.label}</Text>
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: mark.solved ? RIDGE_SAGE : 'transparent',
                borderWidth: mark.today || mark.solved ? 1.5 : 1,
                borderColor: mark.solved ? RIDGE_SAGE : mark.today ? c.fg : c.border,
              }}
            />
          </View>
        ))}
      </View>

      <View style={{ gap: 8 }}>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Share"
          accessibilityState={{ busy: sharing }}
          disabled={sharing}
          haptic={false}
          onPress={onShare}
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: RIDGE_SAGE,
            opacity: sharing ? 0.55 : 1,
            minHeight: 48,
          }}
        >
          <Text style={{ color: INK, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{sharing ? 'Sharing' : shareLabel}</Text>
        </PressScale>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Route again"
          onPress={onReplay}
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.border,
            minHeight: 48,
          }}
        >
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Route again</Text>
        </PressScale>
      </View>
      {shareNote ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{shareNote}</Text> : null}
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Next ridge at midnight.</Text>
    </View>
  );
}
