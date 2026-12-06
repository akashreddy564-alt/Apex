import { Text } from 'react-native';

import { ContourLoader, PressScale } from '@/components/motion';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  /** Accessibility label when it differs from the visible text. */
  a11y?: string;
  compact?: boolean;
  /** `ink`: black, for social and setup actions, so the orange stays for the big moments (start, continue, join). */
  tone?: 'accent' | 'ink';
}

/** Bone fill. One per screen. */
export function PrimaryButton({ label, onPress, disabled, busy, a11y, compact, tone = 'accent' }: ButtonProps) {
  const c = useColors();
  const fill = tone === 'ink' ? c.fg : c.accent;
  const ink = tone === 'ink' ? c.bg : c.onAccent;
  const off = disabled || busy;
  return (
    <PressScale
      to={0.96}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={{ alignItems: 'center', justifyContent: 'center', borderRadius: 16,
        backgroundColor: fill,
        opacity: off ? 0.5 : 1,
        paddingVertical: compact ? 9 : 14,
        paddingHorizontal: compact ? 16 : 20,
        minHeight: compact ? 38 : 48,
      }}
    >
      {busy ? (
        <ContourLoader size="sm" color={ink} />
      ) : (
        <Text style={{ color: ink, fontFamily: fonts.uiSemibold, fontSize: compact ? 14 : 15 }}>
          {label}
        </Text>
      )}
    </PressScale>
  );
}

/** Surface fill with a raised hairline (so it still reads on a card), for everything that isn't the main action. */
export function SecondaryButton({ label, onPress, disabled, busy, a11y, compact }: ButtonProps) {
  const c = useColors();
  const off = disabled || busy;
  return (
    <PressScale
      to={0.96}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={{ alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.raised,
        opacity: off ? 0.5 : 1,
        paddingVertical: compact ? 9 : 14,
        paddingHorizontal: compact ? 16 : 20,
        minHeight: compact ? 38 : 48,
      }}
    >
      {busy ? (
        <ContourLoader size="sm" color={c.fg2} />
      ) : (
        <Text style={{ color: c.fg2, fontFamily: fonts.uiSemibold, fontSize: compact ? 14 : 15 }}>
          {label}
        </Text>
      )}
    </PressScale>
  );
}
