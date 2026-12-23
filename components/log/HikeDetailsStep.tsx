import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useImperativeHandle, useState, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HideFromFeedRow } from '@/components/log/HideFromFeedRow';
import { HikeDetailsFields } from '@/components/log/HikeDetailsFields';
import { HikeNotesField } from '@/components/log/HikeNotesField';
import { HikePhotosField } from '@/components/log/HikePhotosField';
import { haptics, PressScale } from '@/components/motion';
import { DifficultyBar } from '@/components/ranking/DifficultyBar';
import { useColors } from '@/hooks/useColors';
import { useHikeDetailsForm } from '@/hooks/useHikeDetailsForm';
import { editHikePhotos } from '@/lib/editHikePhotos';
import { formatDistance, formatDuration } from '@/lib/format';
import { pushLog, setHikeHidden } from '@/lib/remoteSync';
import { useTrailCache } from '@/stores/trailCache';
import { fonts, numericStyle } from '@/theme/tokens';

export interface HikeDetailsStepHandle {
  /** Keeps what was typed when the step is closed instead of finished. */
  save: () => void;
}

/**
 * The first step after a hike, while it's fresh: photos, a note, how hard it
 * was and who came. All optional. Terrain, conditions and gear wait behind one
 * row, so the step reads as four things rather than nine.
 */
export function HikeDetailsStep({
  ref,
  logId,
  difficulty,
  onDifficulty,
  onNext,
  onUnhide,
}: {
  ref?: Ref<HikeDetailsStepHandle>;
  logId: string;
  difficulty: number | null;
  onDifficulty: (value: number | null) => void;
  onNext: () => void;
  /** "Hide from feed" was turned off, so this hike should post. */
  onUnhide?: (logId: string) => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const form = useHikeDetailsForm(logId);
  const { log } = form;
  const trailName = useTrailCache((s) => s.trails.find((t) => t.id === log?.trail_id)?.name ?? 'Your hike');
  const [more, setMore] = useState(false);

  const save = () => {
    if (!log) return;
    const turned = form.hidden !== (log.hidden === true);
    useTrailCache.getState().updateLog(log.id, { ...form.patch(), hidden: form.hidden });
    if (turned && form.hidden) {
      // Takes down a post that's already up.
      void setHikeHidden(log.id, true);
      return;
    }
    const saved = useTrailCache.getState().logs.find((l) => l.id === log.id);
    if (saved) void pushLog(saved);
    // Shown again: whoever owns the ranking step posts it once that's done, with its new score.
    if (turned) onUnhide?.(log.id);
  };
  useImperativeHandle(ref, () => ({ save }));

  const facts = [
    log?.distance_km ? formatDistance(log.distance_km) : null,
    log && log.duration_seconds > 0 ? formatDuration(log.duration_seconds) : null,
  ].filter(Boolean);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={false}
      >
        <Text accessibilityRole="header" numberOfLines={2} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 30, lineHeight: 34 }}>
          {trailName}
        </Text>
        <Text style={{ marginTop: 6, color: c.fgMuted, fontSize: 14, ...numericStyle('medium') }}>
          {[...facts, 'Everything here is optional'].join(' · ')}
        </Text>

        <View style={{ marginTop: 18, gap: 12 }}>
          {/* Straight onto the hike: an upload can finish after this step is gone. */}
          <HikePhotosField photos={log?.photos ?? []} onChange={(edit) => editHikePhotos(logId, edit)} large />
          <HikeNotesField value={form.notes} onChange={form.setNotes} />
        </View>

        <View style={{ marginTop: 22, marginBottom: 16 }}>
          <DifficultyBar value={difficulty} onChange={onDifficulty} />
        </View>

        <HikeDetailsFields value={form.value} onChange={form.setValue} part="people" />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: more }}
          onPress={() => {
            haptics.select();
            setMore((open) => !open);
          }}
        >
          <View style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.raised }}>
            <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Trail conditions and gear</Text>
            {more ? <ChevronUp size={18} color={c.fgMuted} /> : <ChevronDown size={18} color={c.fgMuted} />}
          </View>
        </Pressable>
        {more ? <HikeDetailsFields value={form.value} onChange={form.setValue} part="extras" /> : null}
        <HideFromFeedRow hidden={form.hidden} onChange={form.setHidden} />
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: c.raised, backgroundColor: c.bg }}>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Next, rank this hike"
          onPress={() => {
            save();
            onNext();
          }}
          style={{ minHeight: 54, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>Next: rank it</Text>
        </PressScale>
      </View>
    </KeyboardAvoidingView>
  );
}
