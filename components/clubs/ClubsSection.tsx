import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { GoRow } from '@/components/clubs/bits';
import { SecondaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import type { MyClubs } from '@/lib/clubs/club';
import { cardStyle, fonts } from '@/theme/tokens';

/** Social's clubs: the ones you're in, and the way to the rest. Casual groups stay on their own tab. */
export function ClubsSection({ mine }: { mine: MyClubs }) {
  const c = useColors();
  const router = useRouter();
  const waiting = mine.requests.filter((r) => r.state === 'pending').length;
  return (
    <View className="mx-4 mt-4">
      <View style={cardStyle(c)}>
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>Your clubs</Text>
        {mine.clubs.length === 0 ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginTop: 6 }}>
            For hiking clubs with leaders and outings. You join with a link from someone in the club.
          </Text>
        ) : null}
        <View className="mt-2">
          {mine.clubs.map((k, i) => (
            <GoRow key={k.id} first={i === 0} title={k.name} detail={k.region} to={{ pathname: '/clubs/[slug]', params: { slug: k.slug } }} />
          ))}
        </View>
      </View>
      <View className="mt-3">
        <SecondaryButton label={waiting ? 'All clubs, and the one you asked to join' : 'All clubs'} onPress={() => router.push('/clubs')} />
      </View>
    </View>
  );
}
