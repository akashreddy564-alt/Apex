import { ChevronLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

export type FlowStep = 'details' | 'rank' | 'share';
const LABELS: Record<FlowStep, string> = { details: 'Details', rank: 'Rank', share: 'Share' };

export function FlowIconButton({
  label,
  onPress,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 14,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.raised,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
        }}
      >
        {children}
      </View>
    </Pressable>
  );
}

/**
 * The top of every step after a hike: a way out, and where you are of
 * Details, Rank, Share. The steps already done stay filled in.
 */
export function FlowHeader({
  steps,
  step,
  onClose,
  onBack,
  right,
}: {
  steps: readonly FlowStep[];
  step: FlowStep;
  onClose: () => void;
  /** Shows a back arrow instead of the X. */
  onBack?: () => void;
  right?: ReactNode;
}) {
  const c = useColors();
  const at = steps.indexOf(step);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 }}>
      <FlowIconButton label={onBack ? 'Back' : 'Close'} onPress={onBack ?? onClose}>
        {onBack ? <ChevronLeft size={20} strokeWidth={2} color={c.fgMuted} /> : <X size={18} strokeWidth={1.75} color={c.fgMuted} />}
      </FlowIconButton>
      <View
        accessible
        accessibilityLabel={steps.length > 1 ? `Step ${at + 1} of ${steps.length}, ${LABELS[step]}` : LABELS[step]}
        style={{ flex: 1, flexDirection: 'row', gap: 6 }}
      >
        {steps.length > 1
          ? steps.map((name, i) => (
              <View key={name} style={{ flex: 1, gap: 5 }}>
                <View style={{ height: 3, borderRadius: 2, backgroundColor: i <= at ? c.accent : c.raised }} />
                <Text
                  maxFontSizeMultiplier={1.2}
                  style={{ color: i === at ? c.fg : c.fgFaint, fontFamily: i === at ? fonts.uiSemibold : fonts.uiMedium, fontSize: 12, textAlign: 'center' }}
                >
                  {LABELS[name]}
                </Text>
              </View>
            ))
          : null}
      </View>
      {/* Same width as the left button, so the steps sit centred. */}
      {right ?? <View style={{ width: 40 }} />}
    </View>
  );
}
