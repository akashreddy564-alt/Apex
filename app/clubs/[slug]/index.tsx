import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Card, ClubScreen, GoRow, Numbers, openOnWeb, Part, Signup, Title, Words, Wrong } from '@/components/clubs/bits';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { Segmented } from '@/components/social/Segmented';
import { useClubAction, useClubData } from '@/hooks/useClubs';
import { atLeast, type Home, type Outing, type Search } from '@/lib/clubs/club';
import { wantsLine } from '@/lib/clubs/words';
import { dayLine } from '@/lib/clubsApi';
import { formatDistance } from '@/lib/format';

function Club({ club: k }: { club: Home }) {
  const router = useRouter();
  const { run, busy, error } = useClubAction();
  const searches = useClubData<{ mine: Search[]; club: Search[] } | null>('my_hike_setup', { p_club: k.club.id }, k.routes > 0);
  const [when, setWhen] = useState<'year' | 'all'>(k.sums.year.hikes ? 'year' : 'all');
  const { slug, name } = k.club;
  const leads = atLeast(k.role, 'leader');
  const outing = (o: Pick<Outing, 'id'>) => ({ pathname: '/clubs/[slug]/outings/[id]' as const, params: { slug, id: o.id } });
  const sums = k.sums[when];
  const presets = [...(searches.data?.club ?? []), ...(searches.data?.mine ?? [])].slice(0, 4);

  const leave = () =>
    Alert.alert(`Leave ${name}?`, 'You lose sight of its routes and outings. To come back you’d ask to join again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => void run('leave_club', { p_club: k.club.id }).then((ok) => ok && router.replace('/clubs')) },
    ]);

  return (
    <View>
      <Title>{name}</Title>
      {k.club.region ? <Words muted>{k.club.region}</Words> : null}

      {k.lead?.to_close.map((o) => (
        <Part key={o.id}>
          <Card>
            <Words strong>{`${o.title}, ${dayLine(o.hike_on)}`}</Words>
            <Words muted>Back safely? Close it so members can say how it went.</Words>
            <PrimaryButton compact tone="ink" label="Close outing" onPress={() => router.push(outing(o))} />
          </Card>
        </Part>
      ))}
      {k.offered || k.admin?.waiting ? (
        <Part>
          <GoRow first title={k.offered ? `You’ve been asked to take over ${name}` : `${k.admin!.waiting} waiting to join`} detail="Answer on the web" to={() => openOnWeb(`clubs/${slug}${k.offered ? '' : '/people'}`)} />
        </Part>
      ) : null}

      <Part title="Next outing">
        {k.next ? (
          <Card>
            <Words muted small>{dayLine(k.next.hike_on)}</Words>
            <GoRow first title={k.next.title} detail={[k.next.route_name, k.next.area].filter(Boolean).join(', ')} to={outing(k.next)} />
            <Numbers of={k.next} />
            {k.next.hike_on >= k.club.today ? <Signup url={k.next.signup_url} /> : null}
          </Card>
        ) : (
          <Words muted>Nothing posted yet.</Words>
        )}
      </Part>

      {k.recent ? (
        <Part title="Last outing">
          <Card>
            <Words muted small>{dayLine(k.recent.hike_on)}</Words>
            <Words strong>{k.recent.title}</Words>
            <Words muted>{k.recent.done?.route?.name ?? k.recent.route_name}</Words>
            <PrimaryButton compact tone="ink" label={k.recent.answer ? 'Edit response' : 'I went on this hike'} onPress={() => router.push(outing(k.recent!))} />
          </Card>
        </Part>
      ) : null}

      {k.routes > 0 ? (
        <Part title="Find a hike">
          {presets.map((s, i) => (
            <GoRow key={s.id} first={i === 0} title={s.name} detail={wantsLine(s.wants, 'mi')} to={{ pathname: '/clubs/[slug]/find', params: { slug, search: s.id } }} />
          ))}
          <GoRow first={!presets.length} title={k.routes === 1 ? 'The one route so far' : `All ${k.routes} routes`} to={{ pathname: '/clubs/[slug]/find', params: { slug } }} />
        </Part>
      ) : null}

      <Part>
        <GoRow first title="Outings" detail={k.to_answer ? `${k.to_answer} recent ones you haven’t answered` : 'Coming up, and done'} to={{ pathname: '/clubs/[slug]/outings', params: { slug } }} />
        {k.shortlists.map((l) => (
          <GoRow key={l.id} title={l.title} detail="Shortlist, on the web" to={() => openOnWeb(`clubs/${slug}/shortlists/${l.id}`)} />
        ))}
        {leads ? <GoRow title="Plan an outing or add a route" detail="On the web" to={() => openOnWeb(`clubs/${slug}/outings/new`)} /> : null}
        {k.admin ? <GoRow title="People, invites and settings" detail="On the web" to={() => openOnWeb(`clubs/${slug}/people`)} /> : null}
      </Part>

      {k.sums.all.hikes > 0 ? (
        <Part title="What the club has done">
          <Segmented options={[{ value: 'year', label: 'This year' }, { value: 'all', label: 'Since joining Apex' }]} value={when} onChange={setWhen} />
          <Words strong>
            {`${sums.hikes} club ${sums.hikes === 1 ? 'outing' : 'outings'}, ${formatDistance(sums.route_m / 1000)} of routes${sums.told ? `, ${Math.round(sums.participant_m / 1609.344).toLocaleString('en-US')} participant-miles reported` : ''}`}
          </Words>
          <Words muted small>Outings a leader has closed, each counted once. Participant-miles add up what members said they walked, where at least five answered. It isn’t an attendance record.</Words>
        </Part>
      ) : null}
      {k.club.about ? <Part><Words>{k.club.about}</Words></Part> : null}

      <Part>
        <SecondaryButton label="Continue on the web" onPress={() => openOnWeb(`clubs/${slug}`)} />
        {k.role !== 'owner' ? <SecondaryButton label="Leave this club" busy={busy !== null} onPress={leave} /> : null}
        <Wrong>{error}</Wrong>
      </Part>
    </View>
  );
}

export default function ClubHomeScreen() {
  const { slug = '' } = useLocalSearchParams<{ slug?: string }>();
  const got = useClubData<Home | null>('club_home', { p_slug: slug }, slug !== '');
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ClubScreen got={got}>{(k) => <Club club={k} />}</ClubScreen>
    </>
  );
}
