import { useRouter } from 'expo-router';
import { BadgeCheck, BookUser, Flag, Link2, MountainSnow, TrendingUp, UserCheck, UserPlus, Users, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Skeleton } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { FindContactsRow } from '@/components/social/FindContactsRow';
import { FollowButton } from '@/components/social/FollowButton';
import { useColors } from '@/hooks/useColors';
import { useMyFollowing } from '@/hooks/useFollows';
import { usePeopleYouMayKnow } from '@/hooks/usePeopleYouMayKnow';
import { suggestionReason, type Suggestion } from '@/lib/peopleYouMayKnowRules';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

const CARD = 150;

function reasonIcon(s: Suggestion): LucideIcon {
  switch (s.kind) {
    case 'invite':
      return Link2;
    case 'contact':
      return BookUser;
    case 'follows_you':
      return UserCheck;
    case 'group':
      return Flag;
    case 'school':
      return BadgeCheck;
    case 'active':
      return s.mutuals > 0 ? Users : MountainSnow;
    case 'new':
      return UserPlus;
    case 'popular':
      return s.mutuals > 0 ? Users : TrendingUp;
    default:
      return s.followsMe && s.mutuals === 0 ? UserCheck : Users;
  }
}

export function SuggestionCard({ p, following, onHide }: { p: Suggestion; following: boolean; onHide: () => void }) {
  const c = useColors();
  const router = useRouter();
  const Icon = reasonIcon(p);
  // Personal reasons (an invite, a contact, a follow back, your school, a shared group) get the warm color; the rest stay quiet.
  const strong = p.kind === 'invite' || p.kind === 'contact' || p.kind === 'follows_you' || p.kind === 'school' || p.kind === 'group' || (p.kind === null && p.followsMe);
  const tint = strong ? c.climb : c.fgMuted;
  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      style={{
        width: CARD,
        borderRadius: 18,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.raised,
        paddingHorizontal: 10,
        paddingTop: 18,
        paddingBottom: 12,
        alignItems: 'center',
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Hide ${p.displayName}`}
        onPress={onHide}
        hitSlop={10}
        style={{ position: 'absolute', top: 9, right: 9, zIndex: 1 }}
      >
        <X size={15} strokeWidth={2} color={c.fgFaint} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${p.displayName}, ${suggestionReason(p)}`}
        onPress={() => router.push({ pathname: '/friend/[id]', params: { id: p.id } })}
        className="items-center active:opacity-80"
        style={{ width: '100%' }}
      >
        <Avatar name={p.displayName} size={66} path={p.avatarPath} />
        <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14, marginTop: 10 }}>
          {p.displayName}
        </Text>
        <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, marginTop: 1 }}>
          @{p.username}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            marginTop: 8,
            paddingHorizontal: 8,
            height: 22,
            maxWidth: '100%',
            borderRadius: 11,
            backgroundColor: withAlpha(tint, strong ? 0.12 : 0.08),
          }}
        >
          <Icon size={11} strokeWidth={2.2} color={tint} />
          <Text numberOfLines={1} style={{ flexShrink: 1, color: strong ? tint : c.fg2, fontFamily: fonts.uiMedium, fontSize: 11 }}>
            {suggestionReason(p)}
          </Text>
        </View>
      </Pressable>
      <View style={{ marginTop: 10 }}>
        <FollowButton personId={p.id} name={p.displayName} following={following} compact />
      </View>
    </Animated.View>
  );
}

function Cards({ people, following, onHide, inset = 16 }: { people: Suggestion[]; following: ReadonlySet<string>; onHide: (id: string) => void; inset?: number }) {
  return (
    <ScrollView
      horizontal
      scrollsToTop={false}
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: inset - 16 }}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingTop: 12 }}
    >
      {people.map((p) => (
        <SuggestionCard key={p.id} p={p} following={following.has(p.id)} onHide={() => onHide(p.id)} />
      ))}
    </ScrollView>
  );
}

/**
 * The same people, for Home's feed and Find hikers: a title and the cards, and
 * nothing at all when there's no one to suggest. `inset` is the side padding of
 * the screen it's on, so the cards still run to the edge.
 */
export function SuggestedHikers({ title, inset = 0 }: { title: string; inset?: number }) {
  const c = useColors();
  const { people, dismiss } = usePeopleYouMayKnow();
  const { ids } = useMyFollowing();
  if (people.length === 0) return null;
  return (
    <Animated.View entering={FadeIn.duration(260)}>
      <Text accessibilityRole="header" style={{ marginHorizontal: 16 - inset, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
        {title}
      </Text>
      <Cards people={people} following={ids} onHide={dismiss} inset={16 - inset} />
    </Animated.View>
  );
}

/**
 * People you may know (054, 062): who invited you, who follows you, who's at
 * your school or company, who your follows follow, who's in your groups, then
 * hikers who share, new hikers and the most followed, so there's always someone. Hidden faces stay
 * hidden on this phone. With no one left, it points you at your invite link.
 */
export function PeopleYouMayKnow() {
  const c = useColors();
  const router = useRouter();
  const { people, loading, dismiss } = usePeopleYouMayKnow();
  const { ids } = useMyFollowing();

  return (
    <View>
      <View className="mx-4 mt-8 flex-row items-baseline justify-between">
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20 }}>People you may know</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/add-friends')} hitSlop={10}>
          <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Search</Text>
        </Pressable>
      </View>

      <FindContactsRow />

      {loading ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <Skeleton shape="tiles" count={1} tile={{ width: CARD, height: 232 }} />
        </View>
      ) : people.length === 0 ? (
        <Animated.View entering={FadeIn.duration(220)}>
          <Text className="mx-4 mt-3" style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
            You’ve seen everyone we’d suggest for now. Search by name, or send your invite link to the people you hike with.
          </Text>
        </Animated.View>
      ) : (
        <Animated.View entering={FadeIn.duration(260)}>
          <Cards people={people} following={ids} onHide={dismiss} />
        </Animated.View>
      )}
    </View>
  );
}
