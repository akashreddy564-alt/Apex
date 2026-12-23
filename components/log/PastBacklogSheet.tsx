import { Camera, Clock, MapPin, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View, KeyboardAvoidingView, Platform } from 'react-native';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HikeDateField } from '@/components/log/HikeDateField';
import { HikeDetailsFields } from '@/components/log/HikeDetailsFields';
import { HikePhotosField } from '@/components/log/HikePhotosField';
import { PastHikeSuggestions } from '@/components/log/PastHikeSuggestions';
import { PlaceSearchField } from '@/components/log/PlaceSearchField';
import { lacksPlace } from '@/lib/placeLabel';
import { TrailNameField } from '@/components/log/TrailNameField';
import { Eyebrow, PressScale } from '@/components/motion';
import { Wheel } from '@/components/motion/YearWheel';
import type { PastBacklogModel } from '@/hooks/usePastBacklog';
import { useColors } from '@/hooks/useColors';
import { backlogDateLabel, whenNote, type BacklogItem, type BacklogPatch, type BacklogWhen } from '@/lib/pastBacklog';
import { BUCKETS, BUCKET_BANDS, type Bucket } from '@/lib/ranking';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle } from '@/theme/tokens';
import type { Trail } from '@/types/trail';
import { KeyboardDismissRoot } from '@/components/keyboard/KeyboardDismissRoot';

interface PastBacklogSheetProps {
  visible: boolean;
  trails: Trail[];
  model: PastBacklogModel;
  onClose: () => void;
  onCommit: () => void;
  /** The single-hike sheet. No longer linked from here; kept so callers don't change. */
  onDetailed?: () => void;
}

function selectWhen(current: BacklogWhen, kind: BacklogWhen['kind']): BacklogWhen {
  if (kind === 'day') return { kind: 'day', day: current.day ?? new Date() };
  return { kind };
}

/**
 * Add several past hikes, rate each in place, then rank the batch.
 * Trail is the only required fact. Date and stats stay optional.
 */
export function PastBacklogSheet({ visible, trails, model, onClose, onCommit }: PastBacklogSheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [armed, setArmed] = useState(false);
  const [datingKey, setDatingKey] = useState<string | null>(null);
  const [detailsKey, setDetailsKey] = useState<string | null>(null);
  // The hike whose time is being set, in a panel over the list (never inside it, so the page still scrolls).
  const [timingKey, setTimingKey] = useState<string | null>(null);
  const timing = model.items.find((item) => item.key === timingKey) ?? null;
  // Set when "Rate each hike" is pressed: the hikes still waiting on a rating get called out.
  const [flagged, setFlagged] = useState(false);
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const listY = useRef(0);
  const rowY = useRef(new Map<string, number>());
  const note = whenNote(model.defaultWhen);
  const unrated = model.items.find((item) => !item.keepRank && !item.bucket) ?? null;

  useEffect(() => {
    if (!visible) {
      setArmed(false);
      setDatingKey(null);
      setDetailsKey(null);
      setTimingKey(null);
      setFlagged(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!unrated) setFlagged(false);
  }, [unrated]);

  // A press while a hike still needs a rating. The rating chips can sit under the keyboard
  // or the date picker on a phone, so the button must never just ignore the tap: bring the
  // first unrated hike into view and call it out.
  const showUnrated = () => {
    if (!unrated) return;
    Keyboard.dismiss();
    setFlagged(true);
    const y = rowY.current.get(unrated.key);
    if (y != null) scrollRef.current?.scrollTo?.({ y: Math.max(0, listY.current + y - 12), animated: !reduceMotion });
  };

  const requestClose = () => {
    if (model.items.length === 0) onClose();
    else setArmed(true);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={requestClose}>
      <KeyboardDismissRoot>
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
            ref={scrollRef}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 128 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <View style={{ marginTop: 16 }}>
              <TrailNameField
                key={visible ? 'open' : 'shut'}
                trails={trails}
                onPick={model.onAddTrail}
                onCreate={model.onCreate}
                onUnavailable={model.onUnavailable}
                onTyping={setTyping}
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

            {model.items.length === 0 ? null : (
              <View style={{ marginTop: 8 }} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
                {model.items.map((item) => (
                  <BacklogRow
                    key={item.key}
                    item={item}
                    flagged={flagged && !item.keepRank && !item.bucket}
                    onLayoutY={(y) => rowY.current.set(item.key, y)}
                    status={model.statusFor(item.trailId)}
                    dating={datingKey === item.key}
                    details={detailsKey === item.key}
                    reduceMotion={Boolean(reduceMotion)}
                    onToggleDate={() => setDatingKey((current) => (current === item.key ? null : item.key))}
                    onEditTime={() => {
                      Keyboard.dismiss();
                      setTimingKey(item.key);
                    }}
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

            {/* Only while the sheet is open: it looks up where the hiker is. */}
            {visible && !typing ? <PastHikeSuggestions items={model.items} onAdd={model.onAddTrail} /> : null}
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
                accessibilityState={{ disabled: !model.summary.canCommit && !unrated }}
                accessibilityHint={unrated ? 'Shows the hikes that still need a rating' : undefined}
                disabled={!model.summary.canCommit && !unrated}
                onPress={model.summary.canCommit ? onCommit : showUnrated}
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
      {timing ? (
        <TimePanel
          name={timing.name}
          hours={timing.hours}
          minutes={timing.minutes}
          bottomInset={insets.bottom}
          onPatch={(patch) => model.onPatch(timing.key, patch)}
          onDone={() => setTimingKey(null)}
        />
      ) : null}
      </KeyboardDismissRoot>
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
  flagged,
  onLayoutY,
  status,
  dating,
  details,
  reduceMotion,
  onToggleDate,
  onEditTime,
  onToggleDetails,
  onRemove,
  onBucket,
  onRankAgain,
  onKeep,
  onWhen,
  onPatch,
}: {
  item: BacklogItem;
  /** Still unrated after "Rate each hike" was pressed. */
  flagged: boolean;
  onLayoutY: (y: number) => void;
  status: { rankedLabel: string | null; loggedBefore: boolean };
  dating: boolean;
  details: boolean;
  reduceMotion: boolean;
  onToggleDate: () => void;
  onEditTime: () => void;
  onToggleDetails: () => void;
  onRemove: () => void;
  onBucket: (bucket: Bucket) => void;
  onRankAgain: () => void;
  onKeep: () => void;
  onWhen: (when: BacklogWhen) => void;
  onPatch: (patch: BacklogPatch) => void;
}) {
  const c = useColors();
  const hasTime = item.hours > 0 || item.minutes > 0;
  const needsPlace = lacksPlace({ region: item.region });
  const extras = item.photos.length + item.gear.length + item.companions.length + item.chips.length;
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.springify().damping(18).stiffness(260)}
      layout={reduceMotion ? undefined : LinearTransition.springify().damping(20).stiffness(210)}
      onLayout={(e) => onLayoutY(e.nativeEvent.layout.y)}
      style={{ borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 12 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }} numberOfLines={1}>
            {item.name}
          </Text>
          {needsPlace ? (
            status.loggedBefore && !status.rankedLabel ? (
              <Text style={{ marginTop: 2, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Logged before</Text>
            ) : null
          ) : (
            <View style={{ marginTop: 2, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <MapPin size={12} strokeWidth={2} color={c.fgMuted} />
              <Text style={{ flex: 1, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }} numberOfLines={1}>
                {item.region}
                {status.loggedBefore && !status.rankedLabel ? ' · Logged before' : ''}
              </Text>
            </View>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} onPress={onRemove} hitSlop={8} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          <X size={16} strokeWidth={1.75} color={c.fgFaint} />
        </Pressable>
      </View>

      {/* Your own trail without a place: where it is, right here. */}
      {needsPlace ? (
        <View style={{ marginTop: 10 }}>
          <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11, marginBottom: 4 }}>Location</Text>
          <PlaceSearchField
            value={item.place ?? ''}
            onChangeText={(place) => onPatch({ place })}
            onPick={(place) => onPatch({ place })}
          />
        </View>
      ) : null}

      {/* Date and time, side by side: time is the number people care about, so it's big and right here. */}
      <View style={{ marginTop: 10, flexDirection: 'row', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Date, ${backlogDateLabel(item.when)}`}
          onPress={onToggleDate}
          style={{ flex: 1, borderRadius: 14, borderWidth: 1, borderColor: dating ? c.fg : c.border, paddingHorizontal: 12, paddingVertical: 8 }}
        >
          <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Date</Text>
          <Text numberOfLines={1} style={{ marginTop: 2, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
            {backlogDateLabel(item.when)}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hasTime ? `Time, ${item.hours} hours ${item.minutes} minutes` : 'Add time'}
          onPress={onEditTime}
          style={{ flex: 1, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: hasTime ? withAlpha(c.accent, 0.1) : 'transparent', paddingHorizontal: 12, paddingVertical: 8 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Clock size={11} strokeWidth={2} color={c.fgFaint} />
            <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Time</Text>
          </View>
          {hasTime ? (
            <Text style={{ marginTop: 2, color: c.fg, fontSize: 15, ...numericStyle('semibold') }}>
              {item.hours}h {String(item.minutes).padStart(2, '0')}m
            </Text>
          ) : (
            <Text style={{ marginTop: 2, color: c.fg2, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Add time</Text>
          )}
        </Pressable>
      </View>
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
        <>
        {flagged ? (
          <Text
            accessibilityLabel={`${item.name} needs a rating`}
            accessibilityLiveRegion="polite"
            style={{ marginTop: 10, color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 13 }}
          >
            Rate this hike to rank it
          </Text>
        ) : null}
        <View style={{ marginTop: flagged ? 6 : 10, flexDirection: 'row', gap: 6 }}>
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
                  borderColor: on ? tone : flagged ? c.accent : c.border,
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
        </>
      )}
      {!item.keepRank && status.rankedLabel ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Keep current rank for ${item.name}`} onPress={onKeep} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 6, minHeight: 32, justifyContent: 'center' }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>Keep current rank</Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={details ? `Hide details for ${item.name}` : `Add photos, gear and more for ${item.name}`}
        onPress={onToggleDetails}
        hitSlop={6}
        style={{ alignSelf: 'flex-start', marginTop: 8, minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <Camera size={15} strokeWidth={1.8} color={c.fg2} />
        <Text style={{ color: c.fg2, fontFamily: fonts.uiSemibold, fontSize: 13 }}>
          {details ? 'Hide details' : extras > 0 ? `Photos, gear & more · ${extras} added` : 'Add photos, gear & more'}
        </Text>
      </Pressable>
      {details ? (
        <View style={{ marginTop: 4, gap: 8 }}>
          <HikePhotosField photos={item.photos} onChange={(edit) => onPatch({ photos: edit(item.photos) })} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field label="Miles" value={item.distanceText} placeholder="mi" decimal onChange={(value) => onPatch({ distanceText: value })} />
            <Field label="Climb ft" value={item.climbText} placeholder="ft" onChange={(value) => onPatch({ climbText: value })} />
          </View>
          <HikeDetailsFields
            value={{ chips: item.chips, gear: item.gear, companions: item.companions }}
            onChange={(next) => onPatch({ chips: next.chips, gear: next.gear, companions: next.companions })}
          />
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

/** Wheel values: 0–23 hours, every minute. */
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/**
 * Hours and minutes on two wheels, in a panel over the list. The list behind
 * can't scroll while it's up, so a flick only ever turns a wheel.
 */
function TimePanel({
  name,
  hours,
  minutes,
  bottomInset,
  onPatch,
  onDone,
}: {
  name: string;
  hours: number;
  minutes: number;
  bottomInset: number;
  onPatch: (patch: BacklogPatch) => void;
  onDone: () => void;
}) {
  const c = useColors();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Done setting time" onPress={onDone} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.28)' }} />
      <Animated.View
        entering={FadeInDown.duration(180)}
        style={{ backgroundColor: c.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 14, paddingBottom: Math.max(bottomInset, 16) }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>How long it took</Text>
            <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{name}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={onDone} hitSlop={8} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 }}>
            <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>Done</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
          <View style={{ flex: 1 }}>
            <Wheel values={HOURS} value={hours} onChange={(next) => onPatch({ hours: next })} label="Hours" format={(n) => `${n} h`} rim={c.surface} />
          </View>
          <View style={{ flex: 1 }}>
            <Wheel
              values={MINUTES}
              value={minutes}
              onChange={(next) => onPatch({ minutes: next })}
              label="Minutes"
              format={(n) => `${String(n).padStart(2, '0')} m`}
              rim={c.surface}
            />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
