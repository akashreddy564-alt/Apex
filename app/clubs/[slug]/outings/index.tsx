import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ClubScreen, GoRow, Title, Words, Wrong } from '@/components/clubs/bits';
import { Skeleton } from '@/components/motion';
import { SecondaryButton } from '@/components/social/Buttons';
import { Segmented } from '@/components/social/Segmented';
import { useClubData } from '@/hooks/useClubs';
import type { Home, Outing } from '@/lib/clubs/club';
import { factsLine } from '@/lib/clubs/words';
import { dayLine } from '@/lib/clubsApi';

const KINDS = [{ value: 'coming', label: 'Coming up' }, { value: 'done', label: 'Done' }, { value: 'off', label: 'Called off' }] as const;
type Kind = (typeof KINDS)[number]['value'];
const NONE: Record<Kind, string> = { coming: 'Nothing posted yet.', done: 'No outing has been closed yet.', off: 'Nothing has been called off.' };
const PAGE = 30;

function List({ club: k, kind, from, onMove }: { club: Home; kind: Kind; from: number; onMove: (from: number) => void }) {
  const got = useClubData<{ hikes: Outing[]; more: boolean }>('club_hikes_list', { p_club: k.club.id, p_kind: kind, p_offset: from });
  if (got.loading) return <Skeleton shape="row" count={4} />;
  if (got.error || !got.data) return <Wrong retry={() => void got.refetch()}>{got.error ?? 'Something went wrong. Try again.'}</Wrong>;
  const { hikes, more } = got.data;
  return (
    <View>
      {hikes.length === 0 ? <Words muted>{NONE[kind]}</Words> : null}
      {hikes.map((o, i) => (
        <GoRow
          key={o.id}
          first={i === 0}
          title={o.title}
          detail={[dayLine(o.hike_on), `${o.done?.route?.name ?? o.route_name}, ${factsLine(o.done ? { ...o, ...o.done } : o, 'mi')}`, kind === 'done' ? (o.answer?.check ? 'Check your answer' : o.answer ? 'You answered' : 'Were you there?') : kind === 'coming' && o.hike_on < k.club.today ? 'Waiting for the leader to close it' : null].filter(Boolean).join('\n')}
          to={{ pathname: '/clubs/[slug]/outings/[id]', params: { slug: k.club.slug, id: o.id } }}
        />
      ))}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        {from > 0 ? <SecondaryButton compact label="Newer" onPress={() => onMove(Math.max(0, from - PAGE))} /> : null}
        {more ? <SecondaryButton compact label="Older" onPress={() => onMove(from + PAGE)} /> : null}
      </View>
    </View>
  );
}

function Outings({ club }: { club: Home }) {
  const [at, setAt] = useState<{ kind: Kind; from: number }>({ kind: 'coming', from: 0 });
  return (
    <View style={{ gap: 16 }}>
      <Title>Outings</Title>
      <Segmented options={KINDS} value={at.kind} onChange={(kind) => setAt({ kind, from: 0 })} />
      <List club={club} {...at} onMove={(from) => setAt({ ...at, from })} />
    </View>
  );
}

export default function OutingsScreen() {
  const { slug = '' } = useLocalSearchParams<{ slug?: string }>();
  const got = useClubData<Home | null>('club_home', { p_slug: slug }, slug !== '');
  return (
    <>
      <Stack.Screen options={{ title: got.data?.club.name ?? '' }} />
      <ClubScreen got={got}>{(k) => <Outings club={k} />}</ClubScreen>
    </>
  );
}
