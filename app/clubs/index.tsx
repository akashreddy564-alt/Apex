import { View } from 'react-native';

import { Card, ClubScreen, GoRow, openOnWeb, Part, Title, Words, Wrong } from '@/components/clubs/bits';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useClubAction, useMyClubs } from '@/hooks/useClubs';
import { ROLES, type MyClubs } from '@/lib/clubs/club';

const WAITS = { pending: 'Waiting for someone in the club to say yes', rejected: 'They didn’t let you in', removed: 'You were taken out of the club' } as const;

function Clubs({ mine }: { mine: MyClubs }) {
  const { run, busy, error } = useClubAction();
  return (
    <View>
      <Title>Your clubs</Title>
      {mine.clubs.length ? (
        <View style={{ marginTop: 14 }}>
          {mine.clubs.map((k, i) => (
            <GoRow
              key={k.id}
              first={i === 0}
              title={k.name}
              detail={[k.region, k.role === 'member' ? null : ROLES[k.role], k.waiting ? `${k.waiting} waiting to join` : null, k.offered ? 'You’ve been asked to take over' : null].filter(Boolean).join(' · ')}
              to={{ pathname: '/clubs/[slug]', params: { slug: k.slug } }}
            />
          ))}
        </View>
      ) : (
        <View style={{ marginTop: 10 }}>
          <Words muted>A hiking club’s routes, its next outing, and what members thought of the last one. You join with a link from someone in the club.</Words>
        </View>
      )}
      {mine.requests.length ? (
        <Part title="You asked to join">
          {mine.requests.map((r) => (
            <Card key={r.ref}>
              <Words strong>{WAITS[r.state]}</Words>
              {r.state === 'pending' ? (
                <>
                  <Words muted small>{`Tell someone in the club this code, so they know it’s you: ${r.ref}`}</Words>
                  <SecondaryButton compact label="Take it back" busy={busy === r.ref} onPress={() => void run('withdraw_club_request', { p_ref: r.ref }, r.ref)} />
                </>
              ) : null}
            </Card>
          ))}
          <Wrong>{error}</Wrong>
        </Part>
      ) : null}
      <Part>
        <PrimaryButton tone="ink" label="Start a club on the web" onPress={() => openOnWeb('clubs/new')} />
        <Words muted small>Got an invite link? Open it in your browser and sign in there with this account. The club shows here once they let you in.</Words>
      </Part>
      <Part>
        <GoRow first title="All my hikes" detail="Logged here, imported, and with clubs" to="/my-hikes" />
      </Part>
    </View>
  );
}

/** The clubs you're in, and the ones you've asked to join. */
export default function ClubsScreen() {
  return <ClubScreen got={useMyClubs()}>{(mine) => <Clubs mine={mine} />}</ClubScreen>;
}
