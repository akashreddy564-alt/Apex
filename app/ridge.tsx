import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics, PressScale } from '@/components/motion';
import { RidgeBoard } from '@/components/ridge/RidgeBoard';
import { RidgeResult } from '@/components/ridge/RidgeResult';
import { useColors } from '@/hooks/useColors';
import { useRidge } from '@/hooks/useRidge';
import { dayOfMonth, monthShort, puzzleNumber, weekdayShort } from '@/lib/ridge/date';
import { formatRidgeTime, shareText } from '@/lib/ridge/stats';
import { fonts, numericStyle } from '@/theme/tokens';

/** Today's ridge. The header carries the name; this screen is the board or the result. */
export default function RidgeScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const ridge = useRidge();
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);

  useEffect(() => {
    if (ridge.phase !== 'celebrate') return;
    haptics.success();
    const handle = setTimeout(ridge.reveal, reduceMotion ? 0 : 760);
    return () => clearTimeout(handle);
  }, [reduceMotion, ridge.phase, ridge.reveal]);

  useEffect(() => {
    if (!copied) return;
    const handle = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(handle);
  }, [copied]);

  const share = async () => {
    if (ridge.shownSeconds == null || sharing) return;
    setSharing(true);
    setShareFailed(false);
    haptics.tapLight();
    const message = shareText({
      date: ridge.today,
      number: puzzleNumber(ridge.today),
      rows: ridge.puzzle.rows,
      cols: ridge.puzzle.cols,
      seconds: ridge.shownSeconds,
      parSeconds: ridge.puzzle.parSeconds,
      streak: ridge.streak,
    });
    try {
      const result = await Share.share({ message });
      if (result.action === Share.dismissedAction) return;
    } catch {
      // No share sheet in this browser. Copy the postcard so the tap still does something.
      const clipboard = (globalThis.navigator as { clipboard?: { writeText?: (value: string) => Promise<void> } } | undefined)
        ?.clipboard;
      try {
        if (!clipboard?.writeText) throw new Error('no clipboard');
        await clipboard.writeText(message);
        setShareFailed(false);
        setCopied(true);
      } catch {
        setShareFailed(true);
      }
    } finally {
      setSharing(false);
    }
  };

  const eyebrow = `${weekdayShort(ridge.today)} ${monthShort(ridge.today)} ${dayOfMonth(ridge.today)} · ${ridge.puzzle.name} · #${ridge.puzzle.number}`;
  const playing = ridge.phase !== 'result';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingBottom: insets.bottom + 8 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2, paddingHorizontal: 16, paddingTop: 12 }}>
        {eyebrow}
      </Text>

      {playing ? (
        <>
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, flexDirection: 'row', alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.fg, fontSize: 36, letterSpacing: -0.6, ...numericStyle('semibold') }}>
                {formatRidgeTime(ridge.elapsedMs / 1000)}
              </Text>
            </View>
            <Text style={{ color: c.fgMuted, fontSize: 15, marginBottom: 6, ...numericStyle('medium') }}>
              {ridge.path.length} / {ridge.puzzle.open}
            </Text>
          </View>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, paddingHorizontal: 16, marginBottom: 12 }}>
            Fill every open cell. Cairns in order.
          </Text>
          <View style={{ paddingHorizontal: 16 }}>
            <RidgeBoard
              puzzle={ridge.puzzle}
              path={ridge.path}
              enabled={ridge.ready && ridge.phase === 'play'}
              rejectNonce={ridge.rejectNonce}
              celebrate={ridge.phase === 'celebrate'}
              onStep={ridge.step}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 16 }}>
            <StepButton label="Undo" disabled={!ridge.ready || ridge.phase !== 'play' || ridge.path.length === 0} onPress={ridge.undo} />
            <StepButton label="Clear" disabled={!ridge.ready || ridge.phase !== 'play' || ridge.path.length === 0} onPress={ridge.clear} />
          </View>
        </>
      ) : ridge.shownSeconds != null ? (
        <RidgeResult
          seconds={ridge.shownSeconds}
          par={ridge.puzzle.parSeconds}
          best={ridge.best}
          streak={ridge.streak}
          maxStreak={ridge.maxStreak}
          solved={ridge.solvedCount}
          marks={ridge.marks}
          sharing={sharing}
          shareLabel={copied ? 'Copied' : 'Share'}
          shareNote={shareFailed ? 'Couldn’t share from this browser.' : null}
          onShare={() => void share()}
          onReplay={ridge.replay}
        />
      ) : null}
    </View>
  );
}

function StepButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      haptic={false}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{label}</Text>
    </PressScale>
  );
}
