import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';
import { formatDistance, formatElevation } from '@/lib/format';
import { planMessage, startOn, timeOfDay } from '@/lib/hikePlan';
import { dayLabel, trailheadPoint } from '@/lib/trailInfo';
import { fonts, numericStyle } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const DAYS = 7;
const STEP_MIN = 30;
const DAY_MIN = 24 * 60;

const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** Day and start time, then the exact text that goes out. You choose who gets it. */
export function SharePlanSheet({
  trail,
  distanceKm,
  gainM,
  seconds,
  open,
  onClose,
}: {
  trail: Trail;
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
  open: boolean;
  onClose: () => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const now = useMemo(() => new Date(), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [day, setDay] = useState(1);
  const [minutes, setMinutes] = useState(7 * 60);
  // A park has no one length, so no finish time to work out: you say when you'll be back.
  const [outFor, setOutFor] = useState(4 * 60);
  const [copied, setCopied] = useState(false);
  const start = startOn(now, day, minutes);
  const backBy = seconds ? null : new Date(start.getTime() + outFor * 60_000);
  const past = start.getTime() < now.getTime() - 60 * 60_000;
  const message = planMessage({
    trail: trail.name,
    region: trail.region,
    numbers: distanceKm != null ? `${formatDistance(distanceKm)}${gainM != null ? `, ${formatElevation(gainM)} of climb` : ''}` : null,
    start,
    walkingSeconds: seconds,
    trailhead: trailheadPoint(trail),
    backBy,
  });

  const share = async () => {
    try {
      await Share.share({ message });
    } catch {
      // Closed without sending, or a browser with no share sheet: there, copy it instead.
      if (Platform.OS !== 'web') return;
      await navigator.clipboard?.writeText(message).then(() => setCopied(true)).catch(() => undefined);
    }
  };

  const stepper = (label: string, text: string, press: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={({ pressed }) => ({
        width: 52,
        height: 48,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: c.fg, fontSize: 22, fontFamily: fonts.uiSemibold }}>{text}</Text>
    </Pressable>
  );

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View style={{ maxHeight: '90%', backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 18, paddingBottom: insets.bottom + 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 24, lineHeight: 28 }}>
              Share your plan
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>Cancel</Text>
            </Pressable>
          </View>
          <Text style={{ paddingHorizontal: 20, marginTop: 4, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
            So someone knows where you are and when to worry.
          </Text>
          <ScrollView contentContainerStyle={{ paddingVertical: 16, gap: 18 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }} accessibilityRole="radiogroup">
              {Array.from({ length: DAYS }, (_, i) => {
                const date = startOn(now, i, 0);
                const on = i === day;
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    onPress={() => setDay(i)}
                    style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? c.accent : c.surface, borderWidth: 1, borderColor: on ? c.accent : c.border }}
                  >
                    <Text style={{ color: on ? c.onAccent : c.fg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{dayLabel(i, ymd(date))}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
              <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiMedium, fontSize: 16 }}>Start</Text>
              {stepper('Start earlier', '−', () => setMinutes((m) => (m - STEP_MIN + DAY_MIN) % DAY_MIN))}
              <Text accessibilityLiveRegion="polite" style={{ minWidth: 92, textAlign: 'center', color: c.fg, fontSize: 20, ...numericStyle('semibold') }}>
                {timeOfDay(start)}
              </Text>
              {stepper('Start later', '+', () => setMinutes((m) => (m + STEP_MIN) % DAY_MIN))}
            </View>
            {backBy ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
                <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiMedium, fontSize: 16 }}>Back by</Text>
                {stepper('Back earlier', '−', () => setOutFor((m) => Math.max(STEP_MIN, m - STEP_MIN)))}
                <Text accessibilityLiveRegion="polite" style={{ minWidth: 92, textAlign: 'center', color: c.fg, fontSize: 20, ...numericStyle('semibold') }}>
                  {timeOfDay(backBy)}
                </Text>
                {stepper('Back later', '+', () => setOutFor((m) => Math.min(DAY_MIN, m + STEP_MIN)))}
              </View>
            ) : null}
            {past ? (
              <Text style={{ paddingHorizontal: 20, color: c.climb, fontFamily: fonts.uiMedium, fontSize: 13 }}>That time has already passed today.</Text>
            ) : null}
            <View style={{ marginHorizontal: 20, padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
              <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 14, lineHeight: 21 }}>{message}</Text>
            </View>
            <Text style={{ paddingHorizontal: 20, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
              This is one message. Apex doesn’t send your location while you hike.
            </Text>
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => void share()} style={({ pressed }) => ({ height: 54, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{copied ? 'Copied' : 'Choose who to send it to'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
