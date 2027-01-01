import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { ClubScreen, GoRow, Ground, Numbers, openOnWeb, Part, Title, Words, Wrong } from '@/components/clubs/bits';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useClubAction, useClubData } from '@/hooks/useClubs';
import type { RoutePage } from '@/lib/clubs/club';
import { tellAgain } from '@/lib/clubs/words';
import { dayLine } from '@/lib/clubsApi';

function ClubRoute({ r }: { r: RoutePage }) {
  const { run, busy, error } = useClubAction();
  const { slug } = r.club;
  const again = tellAgain(r.again);
  return (
    <View>
      <Title>{r.name}</Title>
      <View style={{ gap: 10, marginTop: 6 }}>
        {r.area ? <Words muted>{r.area}</Words> : null}
        {r.status !== 'shared' ? <Words strong>{r.status === 'draft' ? 'Draft, only leaders see it' : 'No longer in the library'}</Words> : null}
        <Numbers of={r} />
        {r.status === 'shared' ? <SecondaryButton label={r.saved ? 'Saved for me' : 'Save for me'} a11y={r.saved ? 'Saved for me. Take it off my list' : 'Save for me'} busy={busy !== null} onPress={() => void run('save_route_for_me', { p_route: r.id, p_on: !r.saved })} /> : null}
        {r.leads && r.status === 'shared' ? <PrimaryButton tone="ink" label="Plan an outing here, on the web" onPress={() => openOnWeb(`clubs/${slug}/outings/new?route=${r.id}`)} /> : null}
        <Wrong>{error}</Wrong>
      </View>
      <Part title="What it’s like">
        <Ground of={r} />
        <Words muted small>Estimated effort uses the Shenandoah formula: distance and climb, nothing else. It can’t know the footing, the weather or how you feel, and no park has graded this route.</Words>
      </Part>
      <Part title="Would repeat">
        <Words>{again ? `${again}.` : 'Shows once at least five members who did the whole route have answered.'}</Words>
      </Part>
      {r.notes.length ? (
        <Part title="What leaders have seen">
          {r.notes.map((n) => (
            <View key={n.id}>
              <Words>{n.body}</Words>
              <Words muted small>{`Seen ${dayLine(n.seen_on)}`}</Words>
            </View>
          ))}
        </Part>
      ) : null}
      {r.hikes.length ? (
        <Part title="Outings here">
          {r.hikes.map((h, i) => <GoRow key={h.id} first={i === 0} title={h.title} detail={dayLine(h.hike_on)} to={{ pathname: '/clubs/[slug]/outings/[id]', params: { slug, id: h.id } }} />)}
        </Part>
      ) : null}
      <Part><SecondaryButton label="Continue on the web" onPress={() => openOnWeb(`clubs/${slug}/routes/${r.id}`)} /></Part>
    </View>
  );
}

const isId = (x: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
export default function ClubRouteScreen() {
  const { slug = '', id = '' } = useLocalSearchParams<{ slug?: string; id?: string }>();
  const got = useClubData<RoutePage | null>('club_route', { p_route: id }, isId(id));
  const data = !isId(id) || (got.data && got.data.club.slug !== slug) ? null : got.data;
  return (
    <>
      <Stack.Screen options={{ title: data?.club.name ?? '' }} />
      <ClubScreen got={{ ...got, data }}>{(r) => <ClubRoute r={r} />}</ClubScreen>
    </>
  );
}
