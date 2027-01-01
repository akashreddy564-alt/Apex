import { Stack, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';

import { AnswerForm } from '@/components/clubs/Answer';
import { Card, ClubScreen, GoRow, Ground, Numbers, openOnWeb, Part, Signup, Title, Words, Wrong } from '@/components/clubs/bits';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useClubAction, useClubData } from '@/hooks/useClubs';
import type { OutingPage } from '@/lib/clubs/club';
import { offDescription, tellFelt } from '@/lib/clubs/words';
import { dayLine } from '@/lib/clubsApi';
import { formatDistance } from '@/lib/format';

function Took({ o }: { o: OutingPage }) {
  const felt = tellFelt(o.felt);
  return (
    <Part title="How it went">
      {o.took ? (
        <Words>{`${o.took.people} members said they went${o.took.participant_m ? `, ${formatDistance(o.took.participant_m / 1000)} between them` : ''}.`}</Words>
      ) : (
        <Words muted>Totals show here once at least five members have answered. They’re added up once a week.</Words>
      )}
      {felt ? <Words>{`${felt}.`}</Words> : null}
      {o.leads && offDescription(o.felt) ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <Words>{offDescription(o.felt)!}</Words>
          <SecondaryButton compact label="Review the route on the web" onPress={() => openOnWeb(`clubs/${o.club.slug}/routes/${o.done?.route?.id ?? o.route_id}/edit`)} />
        </View>
      ) : null}
    </Part>
  );
}

function Outing({ o }: { o: OutingPage }) {
  const { run, busy, error } = useClubAction();
  const { slug, today } = o.club;
  const closed = o.status === 'closed';
  const standing = closed ? 'Done' : o.status === 'cancelled' ? 'Called off' : o.status === 'draft' ? 'Draft, only leaders see it' : o.hike_on < today ? 'Waiting for the leader to close it' : o.hike_on === today ? 'Today' : 'Coming up';
  const shown = o.done ? { ...o, distance_m: o.done.distance_m, gain_m: o.done.gain_m, level: o.done.as_planned ? o.level : null } : o;
  const route = o.done?.route ?? { id: o.route_id, name: o.route_name };
  const ready = o.leads && (o.status === 'published' || o.status === 'draft') && o.hike_on <= today;
  const close = () =>
    Alert.alert('Close this outing?', `You walked ${o.route_name} as planned, ${formatDistance(o.distance_m / 1000)}. It counts as one club outing, and members can say how it went.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close it', onPress: () => void run('close_club_hike', { p_hike: o.id, p_version: o.version, p: { as_planned: true } }) },
    ]);
  return (
    <View>
      <Words strong>{`${dayLine(o.hike_on)}. ${standing}`}</Words>
      <Title>{o.title}</Title>
      <View style={{ gap: 8, marginTop: 4 }}>
        <GoRow first title={route.name} detail={o.area} to={{ pathname: '/clubs/[slug]/routes/[id]', params: { slug, id: route.id } }} />
        <Numbers of={shown} />
        {o.status === 'published' && o.hike_on >= today ? <Signup url={o.signup_url} /> : null}
      </View>
      {ready ? (
        <Part title="Close this outing">
          <Card>
            <Words muted>Once everyone’s back.</Words>
            <PrimaryButton label="We walked it as planned" busy={busy !== null} onPress={close} />
            <SecondaryButton label="It was different on the day" onPress={() => openOnWeb(`clubs/${slug}/outings/${o.id}#close`)} />
            <Wrong>{error}</Wrong>
          </Card>
        </Part>
      ) : null}
      {closed ? <AnswerForm key={`${o.answer?.version ?? 0}-${o.version}`} outing={o} /> : null}
      {closed ? <Took o={o} /> : null}
      <Part title={closed ? 'What was planned' : 'What it’s like'}>
        <Ground of={o} />
        {o.note ? <Words>{o.note}</Words> : null}
        {o.note && o.noted_on ? <Words muted small>{`From the leader, ${dayLine(o.noted_on)}`}</Words> : null}
      </Part>
      {o.notes?.length ? (
        <Part title="Notes to you">
          <Words muted small>Only you can read these. Please don’t pass them on.</Words>
          {o.notes.map((n) => <Card key={n.person}><Words strong>{n.name}</Words><Words>{n.body}</Words></Card>)}
        </Part>
      ) : null}
      <Part><SecondaryButton label={o.leads ? 'Change or share it on the web' : 'Continue on the web'} onPress={() => openOnWeb(`clubs/${slug}/outings/${o.id}`)} /></Part>
    </View>
  );
}

const isId = (x: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
export default function OutingScreen() {
  const { slug = '', id = '' } = useLocalSearchParams<{ slug?: string; id?: string }>();
  const got = useClubData<OutingPage | null>('club_hike', { p_hike: id }, isId(id));
  const data = !isId(id) || (got.data && got.data.club.slug !== slug) ? null : got.data;
  return (
    <>
      <Stack.Screen options={{ title: data?.club.name ?? '' }} />
      <ClubScreen got={{ ...got, data }}>{(o) => <Outing o={o} />}</ClubScreen>
    </>
  );
}
