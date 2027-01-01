import { useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { Card, Part, Words, Wrong } from '@/components/clubs/bits';
import { haptics } from '@/components/motion';
import { SearchChip } from '@/components/search/SearchChip';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useClubAction } from '@/hooks/useClubs';
import { useColors } from '@/hooks/useColors';
import type { MyAnswer, OutingPage } from '@/lib/clubs/club';
import { formatDistance } from '@/lib/format';
import { fonts } from '@/theme/tokens';

const WENT = { full: 'I did the whole route', partial: 'I did part of it', skipped: 'I didn’t go' } as const;
const SAID = { full: 'You did the whole route', partial: 'You did part of it', skipped: 'You didn’t go' } as const;
const AGAIN = { yes: 'Yes', maybe: 'Maybe', no: 'No' } as const;
const FELT = { easier: 'Easier', right: 'About right', harder: 'Harder' } as const;
const REASONS = { pace: 'Pace', footing: 'Footing', steep: 'Steep parts', crossings: 'Crossings', conditions: 'Conditions' } as const;
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
const M_PER_MILE = 1609.344;

/** What was typed, in metres. Undefined when it isn't a distance that fits the outing. */
export function typedPart(text: string, whole: number): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  const miles = /^\d{1,3}(\.\d{0,2})?$|^\.\d{1,2}$/.test(t) ? Number(t) : NaN;
  const m = miles * M_PER_MILE;
  return m > 0 && m <= whole ? Math.round(m * 100) / 100 : undefined;
}

function Pick<K extends string>({ ask, options, on, onPick }: { ask: string; options: Record<K, string>; on: (k: K) => boolean; onPick: (k: K) => void }) {
  return (
    <View style={{ gap: 4 }}>
      <Words strong>{ask}</Words>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }}>
        {(Object.keys(options) as K[]).map((k) => <SearchChip key={k} label={options[k]} on={on(k)} onPress={() => onPick(k)} />)}
      </View>
    </View>
  );
}

/** One member's answer about one outing: three taps at most, and everything after the first is optional. */
export function AnswerForm({ outing: o }: { outing: OutingPage }) {
  const c = useColors();
  const { run, busy, error, setError } = useClubAction();
  const was = o.answer;
  const whole = o.done!.distance_m;
  const [open, setOpen] = useState(!was || was.check);
  const [attended, setAttended] = useState<MyAnswer['attended'] | null>(was?.attended ?? null);
  const [part, setPart] = useState(was?.partial_m ? String(Math.round((was.partial_m / M_PER_MILE) * 10) / 10) : '');
  const [again, setAgain] = useState(was?.again ?? null);
  const [felt, setFelt] = useState(was?.felt ?? null);
  const [reasons, setReasons] = useState<string[]>(was?.reasons ?? []);
  const [note, setNote] = useState(was?.note ?? '');
  const [writing, setWriting] = useState(Boolean(was?.note));
  const input = { borderRadius: 14, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, color: c.fg, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, fontFamily: fonts.ui, fontSize: 16 } as const;

  const save = async () => {
    if (!attended) return setError('Pick one first.');
    const partial_m = attended === 'partial' ? typedPart(part, whole) : null;
    if (partial_m === undefined) return setError(`Type the miles as a number, up to ${formatDistance(whole / 1000)}, or leave it empty.`);
    if (await run('answer_club_hike', { p_hike: o.id, p_version: was?.version ?? null, p: { attended, partial_m, again, felt, reasons, note } })) haptics.success();
  };
  const takeBack = () =>
    Alert.alert('Take your answer back?', 'Your answer and any note to the leader are deleted. Figures that used it are hidden until next week’s.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take it back', style: 'destructive', onPress: () => void run('withdraw_answer', { p_hike: o.id }) },
    ]);

  if (!open && was)
    return (
      <Part title="Your answer">
        <Card>
          <Words strong>{`${SAID[was.attended]}${was.partial_m ? `, ${formatDistance(was.partial_m / 1000)}` : ''}`}</Words>
          {was.again ? <Words>{`Again? ${AGAIN[was.again]}`}</Words> : null}
          {was.felt ? <Words>{`Compared with the description: ${FELT[was.felt].toLowerCase()}${was.reasons.length ? ` (${was.reasons.map((r) => REASONS[r as keyof typeof REASONS]?.toLowerCase()).filter(Boolean).join(', ')})` : ''}`}</Words> : null}
          {was.note ? <Words>{`To the leader: ${was.note}`}</Words> : null}
        </Card>
        <SecondaryButton label="Edit response" onPress={() => setOpen(true)} />
        <SecondaryButton label="Take it back" busy={busy !== null} onPress={takeBack} />
        <Wrong>{error}</Wrong>
      </Part>
    );

  const went = attended !== null && attended !== 'skipped';
  return (
    <Part title={was ? 'Edit your answer' : 'Were you there?'}>
      {was?.check ? <Card><Words>{`The leader changed this outing after you answered${o.done!.correction ? `: “${o.done!.correction}”` : ''}. Check your answer still fits, then save it.`}</Words></Card> : null}
      <View>
        {keys(WENT).map((k) => <SearchChip key={k} label={k === 'full' ? `${WENT.full}, ${formatDistance(whole / 1000)}` : WENT[k]} on={attended === k} onPress={() => setAttended(k)} />)}
      </View>
      {attended === 'partial' ? (
        <View style={{ gap: 6 }}>
          <Words strong>About how many miles?</Words>
          <TextInput accessibilityLabel="About how many miles" value={part} onChangeText={setPart} keyboardType="decimal-pad" maxLength={6} style={input} />
          <Words muted small>Leave it empty if you’re not sure. We won’t guess.</Words>
        </View>
      ) : null}
      {attended === 'full' ? <Pick ask="Would you do this route again?" options={AGAIN} on={(k) => again === k} onPick={(k) => setAgain(again === k ? null : k)} /> : null}
      {went ? <Pick ask="How did it compare with the description?" options={FELT} on={(k) => felt === k} onPick={(k) => setFelt(felt === k ? null : k)} /> : null}
      {went && (felt === 'easier' || felt === 'harder') ? <Pick ask="Because of (optional)" options={REASONS} on={(k) => reasons.includes(k)} onPick={(k) => setReasons(reasons.includes(k) ? reasons.filter((r) => r !== k) : [...reasons, k])} /> : null}
      {attended ? (
        writing ? (
          <View style={{ gap: 6 }}>
            <Words strong>Note to the leader</Words>
            <TextInput accessibilityLabel="Note to the leader" multiline value={note} onChangeText={setNote} maxLength={500} style={{ ...input, minHeight: 92, textAlignVertical: 'top' }} />
            <Words muted small>Goes to the leader who ran this outing, with your name. Other members, leaders and admins can’t read it. They can delete it, or report it to Apex.</Words>
          </View>
        ) : (
          <SecondaryButton compact label="Add a private note to the leader" onPress={() => setWriting(true)} />
        )
      ) : null}
      <Wrong>{error}</Wrong>
      <PrimaryButton label="Save my answer" disabled={!attended} busy={busy !== null} onPress={() => void save()} />
      {was && !was.check ? <SecondaryButton label="Cancel" onPress={() => setOpen(false)} /> : null}
      <Words muted small>Your answer never shows with your name. Members see totals, once at least five people have answered, updated weekly. Five is a start, not a promise that nobody could guess. It doesn’t touch your own ranking or climb.</Words>
    </Part>
  );
}
