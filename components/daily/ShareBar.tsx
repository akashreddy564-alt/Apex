import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

import { sharePostcard } from './sharePostcard';
import { INK, SAGE } from './theme';

/** Share the postcard, then offer another try at today's puzzle. */
export function ShareBar({
  message,
  again,
  onAgain,
  onShare,
}: {
  message: string;
  again: string;
  onAgain: () => void;
  onShare?: () => void | Promise<import('./sharePostcard').ShareOutcome | void>;
}) {
  const c = useColors();
  const [label, setLabel] = useState('Share');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (label !== 'Copied') return;
    const handle = setTimeout(() => setLabel('Share'), 1600);
    return () => clearTimeout(handle);
  }, [label]);

  return (
    <View style={{ gap: 8 }}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={label}
        haptic={false}
        onPress={() => {
          haptics.tapLight();
          const run = onShare ? onShare() : sharePostcard(message);
          void Promise.resolve(run).then((outcome) => {
            if (outcome === 'copied') setLabel('Copied');
            setFailed(outcome === 'failed');
          });
        }}
        style={{ alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: SAGE, minHeight: 48 }}
      >
        <Text style={{ color: INK, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{label}</Text>
      </PressScale>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={again}
        onPress={onAgain}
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
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{again}</Text>
      </PressScale>
      {failed ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Couldn’t share from this browser.</Text> : null}
    </View>
  );
}
