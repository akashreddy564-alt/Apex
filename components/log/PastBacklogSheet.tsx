import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HikeDateField } from '@/components/log/HikeDateField';
import { TrailNameField } from '@/components/log/TrailNameField';
import { Eyebrow, PressScale } from '@/components/motion';
import type { PastBacklogModel } from '@/hooks/usePastBacklog';
import { useColors } from '@/hooks/useColors';
import { backlogDateLabel, whenNote, type BacklogItem, type BacklogWhen } from '@/lib/pastBacklog';
import { BUCKETS, BUCKET_BANDS, type Bucket } from '@/lib/ranking';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

interface PastBacklogSheetProps {
  visible: boolean;
  trails: Trail[];
  model: PastBacklogModel;
  onClose: () => void;
  onCommit: () => void;
  /** The single-hike sheet, for photos and the longer form. */
  onDetailed: () => void;
}

function selectWhen(current: BacklogWhen, kind: BacklogWhen['kind']): BacklogWhen {
  if (kind === 'day') return { kind: 'day', day: current.day ?? new Date() };
  return { kind };
}

/**
 * Add several past hikes, rate each in place, then rank the batch.
 * Trail is the only required fact. Date and stats stay optional.
 */
export function PastBacklogSheet({ visible, trails, model, onClose, onCommit, onDetailed }: PastBacklogSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [armed, setArmed] = useState(false);
  const [datingKey, setDatingKey] = useState<string | null>(null);
  const [detailsKey, setDetailsKey] = useState<string | null>(null);
  const note = whenNote(model.defaultWhen);

  useEffect(() => {
    if (!visible) {
      setArmed(false);
      setDatingKey(null);
      setDetailsKey(null);
    }
  }, [visible]);

  const requestClose = () => {
    if (model.items.length === 0) onClose();
    else setArmed(true);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={requestClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ flex: 1, paddingTop: insets.top + 8 }}>
          <View style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 28, lineHeight: 32 }}>
                Past hikes
              </Text>
              <Text style={{ marginTop: 6, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 }}>{model.line}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={requestClose}
              hitSlop={6}
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} strokeWidth={1.75} color={c.fgMuted} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 128 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <View style={{ marginTop: 16 }}>
              <TrailNameField
                key={visible ? 'open' : 'shut'}
                trails={trails}
                autoFocus
                onPick={model.onAddTrail}
                onCreate={model.onCreate}
                onUnavailable={model.onUnavailable}
              />
            </View>

            {model.notice ? (
              <Text style={{ marginTop: 10, color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>{model.notice}</Text>
            ) : null}

            {model.undoName ? (
              <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ flex: 1, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }} numberOfLines={1}>
                  Removed {model.undoName}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Undo remove ${model.undoName}`} onPress={model.onUndoRemove} hitSlop={8}>
                  <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Undo</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={{ marginTop: 18 }}>
              <Eyebrow>Date for new hikes</Eyebrow>
            </View>
            <View style={{ marginTop: 8, flexDirection: 'row', gap: 6 }}>
              {(['unset', 'last-year', 'day'] as const).map((kind) => (
                <WhenChip
                  key={kind}
                  label={kind === 'unset' ? 'No date' : kind === 'last-year' ? 'Last year' : 'A day'}
                  on={model.defaultWhen.kind === kind}
                  onPress={() => model.onDefaultWhen(selectWhen(model.defaultWhen, kind))}
                />
              ))}
            </View>
            {note ? <Text style={{ marginTop: 8, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>{note}</Text> : null}
            {model.defaultWhen.kind === 'day' && model.defaultWhen.day ? (
              <View style={{ marginTop: 8 }}>
                <HikeDateField
                  value={model.defaultWhen.day}
                  maximumDate={new Date()}
                  onChange={(day) => model.onDefaultWhen({ kind: 'day', day })}
                />
              </View>
            ) : null}

            {model.items.length === 0 ? (
              <View style={{ marginTop: 28 }}>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>Search a trail you've hiked.</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="One hike, with photos"
                  onPress={onDetailed}
                  hitSlop={6}
                  style={{ marginTop: 14, alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 14, textDecorationLine: 'underline' }}>
                    One hike, with photos
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ marginTop: 8 }}>
                {model.items.map((item) => (
                  <BacklogRow
                    key={item.key}
                    item={item}
                    status={model.statusFor(item.trailId)}
                    dating={datingKey === item.key}
                    details={detailsKey === item.key}
                    reduceMotion={Boolean(reduceMotion)}
                    onToggleDate={() => setDatingKey((current) => (current === item.key ? null : item.key))}
                    onToggleDetails={() => setDetailsKey((current) => (current === item.key ? null : item.key))}
                    onRemove={() => model.onRemove(item.key)}
                    onBucket={(bucket) => model.onBucket(item.key, bucket)}
                    onRankAgain={() => model.onRankAgain(item.key)}
                    onKeep={() => model.onKeep(item.key)}
                    onWhen={(when) => model.onWhen(item.key, when)}
                    onPatch={(patch) => model.onPatch(item.key, patch)}
                  />
                ))}
              </View>
            )}
          </ScrollView>

          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 16),
              borderTopWidth: 1,
              borderTopColor: c.border,
              backgroundColor: c.bg,
            }}
          >
            {armed ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 14 }}>
                  Discard {model.items.length === 1 ? 'this hike' : `these ${model.items.length} hikes`}?
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Keep editing"
                    onPress={() => setArmed(false)}
                    style={{ flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Keep editing</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Discard hikes"
                    onPress={onClose}
                    style={{ flex: 1, height: 48, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: c.disliked, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Discard</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <PressScale
                accessibilityRole="button"
                accessibilityLabel={model.summary.label}
                accessibilityState={{ disabled: !model.summary.canCommit }}
                disabled={!model.summary.canCommit}
                onPress={onCommit}
                haptic={false}
                style={{
                  height: 52,
                  borderRadius: 12,
                  backgroundColor: c.accent,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: model.summary.canCommit ? 1 : 0.4,
                }}
              >
                <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{model.summary.label}</Text>
              </PressScale>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function WhenChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flex: 1,
        height: 36,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: on ? c.fg : c.border,
        backgroundColor: on ? c.fg : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: on ? c.bg : c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function BacklogRow({
  item,
  status,
  dating,
  details,
  reduceMotion,
  onToggleDate,
  onToggleDetails,
  onRemove,
  onBucket,
  onRankAgain,
  onKeep,
  onWhen,
  onPatch,
}: {
  item: BacklogItem;
  status: { rankedLabel: string | null; loggedBefore: boolean };
  dating: boolean;
  details: boolean;
  reduceMotion: boolean;
  onToggleDate: () => void;
  onToggleDetails: () => void;
  onRemove: () => void;
  onBucket: (bucket: Bucket) => void;
  onRankAgain: () => void;
  onKeep: () => void;
  onWhen: (when: BacklogWhen) => void;
  onPatch: (patch: Partial<Pick<BacklogItem, 'hours' | 'minutes' | 'notes' | 'distanceText' | 'climbText'>>) => void;
}) {
  const c = useColors();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.springify().damping(18).stiffness(260)}
      layout={reduceMotion ? undefined : LinearTransition.springify().damping(20).stiffness(210)}
      style={{ borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 12 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={{ marginTop: 2, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }} numberOfLines={1}>
            {item.region}
            {status.loggedBefore && !status.rankedLabel ? ' · Logged before' : ''}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={onRemove} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          <X size={16} strokeWidth={1.75} color={c.fgFaint} />
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={`Date, ${backlogDateLabel(item.when)}`} onPress={onToggleDate} hitSlop={4} style={{ alignSelf: 'flex-start', marginTop: 4, minHeight: 28, justifyContent: 'center' }}>
        <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>{backlogDateLabel(item.when)}</Text>
      </Pressable>
      {dating ? (
        <View style={{ marginTop: 8 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['unset', 'last-year', 'day'] as const).map((kind) => (
              <WhenChip
                key={kind}
                label={kind === 'unset' ? 'No date' : kind === 'last-year' ? 'Last year' : 'A day'}
                on={item.when.kind === kind}
                onPress={() => onWhen(selectWhen(item.when, kind))}
              />
            ))}
          </View>
          {item.when.kind === 'day' && item.when.day ? (
            <View style={{ marginTop: 8 }}>
              <HikeDateField value={item.when.day} maximumDate={new Date()} onChange={(day) => onWhen({ kind: 'day', day })} />
            </View>
          ) : null}
        </View>
      ) : null}

      {item.keepRank && status.rankedLabel ? (
        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }} numberOfLines={1}>
            {status.rankedLabel}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Rank ${item.name} again`} onPress={onRankAgain} hitSlop={6} style={{ minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 13 }}>Rank again</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ marginTop: 10, flexDirection: 'row', gap: 6 }}>
          {BUCKETS.map((bucket) => {
            const on = item.bucket === bucket;
            const tone = c[bucket];
            return (
              <Pressable
                key={bucket}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${item.name}, ${BUCKET_BANDS[bucket].label}`}
                onPress={() => onBucket(bucket)}
                style={{
                  flex: 1,
                  height: 36,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: on ? tone : c.border,
                  backgroundColor: on ? withAlpha(tone, 0.18) : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
                }}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? c.fg : c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 12 }}>
                  {BUCKET_BANDS[bucket].label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!item.keepRank && status.rankedLabel ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Keep current rank for ${item.name}`} onPress={onKeep} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 6, minHeight: 32, justifyContent: 'center' }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>Keep current rank</Text>
        </Pressable>
      ) : null}

      <Pressable accessibilityRole="button" accessibilityLabel={details ? `Hide details for ${item.name}` : `Details for ${item.name}`} onPress={onToggleDetails} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 4, minHeight: 32, justifyContent: 'center' }}>
        <Text style={{ color: c.fgFaint, fontFamily: fonts.uiMedium, fontSize: 13 }}>{details ? 'Hide details' : 'Details'}</Text>
      </Pressable>
      {details ? (
        <View style={{ marginTop: 4, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field label="Hours" value={item.hours ? String(item.hours) : ''} placeholder="h" onChange={(value) => onPatch({ hours: Number(value) || 0 })} />
            <Field label="Minutes" value={item.minutes ? String(item.minutes) : ''} placeholder="m" onChange={(value) => onPatch({ minutes: Number(value) || 0 })} />
            <Field label="Miles" value={item.distanceText} placeholder="mi" decimal onChange={(value) => onPatch({ distanceText: value })} />
            <Field label="Climb ft" value={item.climbText} placeholder="ft" onChange={(value) => onPatch({ climbText: value })} />
          </View>
          <TextInput
            value={item.notes}
            onChangeText={(notes) => onPatch({ notes })}
            placeholder="Notes"
            placeholderTextColor={c.fgFaint}
            accessibilityLabel={`Notes for ${item.name}`}
            maxLength={2000}
            multiline
            style={{ minHeight: 40, color: c.fg, fontFamily: fonts.ui, fontSize: 15, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}
          />
        </View>
      ) : null}
    </Animated.View>
  );
}

function Field({
  label,
  value,
  placeholder,
  decimal,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  decimal?: boolean;
  onChange: (value: string) => void;
}) {
  const c = useColors();
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(next) => onChange(next.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, ''))}
        placeholder={placeholder}
        placeholderTextColor={c.fgFaint}
        accessibilityLabel={label}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        maxLength={6}
        style={{ marginTop: 2, height: 32, color: c.fg, ...numericStyle('semibold'), fontSize: 16, borderBottomWidth: 1, borderBottomColor: c.border }}
      />
    </View>
  );
}
