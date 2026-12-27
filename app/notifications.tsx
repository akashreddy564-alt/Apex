import { useFocusEffect, useRouter } from 'expo-router';
import { AtSign, Heart, MessageCircle, TrendingUp, UserPlus, Users, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, RefreshControl, SectionList, Text, View } from 'react-native';

import { Skeleton } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { SecondaryButton } from '@/components/social/Buttons';
import { FollowButton } from '@/components/social/FollowButton';
import { SignInGate } from '@/components/social/SignInGate';
import { useColors } from '@/hooks/useColors';
import { useMyFollowing } from '@/hooks/useFollows';
import { useNotifications } from '@/hooks/useNotifications';
import { actorNames, sectionNotifications, weekTally, type NotificationGroup, type WeekTally } from '@/lib/notificationGroups';
import { notificationTarget, notificationText, shortAge, type NotificationKind } from '@/lib/safetyRules';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle } from '@/theme/tokens';

type Colors = ReturnType<typeof useColors>;

/** The small mark on the avatar, so the list scans by kind. */
function kindMark(kind: NotificationKind, c: Colors): { Icon: LucideIcon; color: string } {
  switch (kind) {
    case 'like':
    case 'comment_like':
      return { Icon: Heart, color: c.loved };
    case 'comment':
    case 'reply':
      return { Icon: MessageCircle, color: c.distance };
    case 'group_join':
      return { Icon: Users, color: c.streak };
    case 'passed':
      return { Icon: TrendingUp, color: c.climb };
    case 'tagged':
      return { Icon: AtSign, color: c.distance };
    default:
      return { Icon: UserPlus, color: c.accent };
  }
}

/** One face, or two overlapping for a folded row, with the kind mark on the corner. */
function Faces({ group }: { group: NotificationGroup }) {
  const c = useColors();
  const { Icon, color } = kindMark(group.kind, c);
  const [first, second] = group.items;
  return (
    <View style={{ width: 48, height: 48 }}>
      {second ? (
        <>
          <View style={{ position: 'absolute', top: 0, left: 0 }}>
            <Avatar name={second.actorName} userId={second.actorId} size={34} />
          </View>
          <View style={{ position: 'absolute', bottom: 0, right: 0, borderRadius: 999, borderWidth: 2, borderColor: c.bg }}>
            <Avatar name={first!.actorName} userId={first!.actorId} size={34} />
          </View>
        </>
      ) : (
        <Avatar name={first!.actorName} userId={first!.actorId} size={44} />
      )}
      <View
        style={{
          position: 'absolute',
          right: -4,
          bottom: -4,
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: color,
          borderWidth: 2,
          borderColor: c.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={11} strokeWidth={2.6} color={c.bg} fill={group.kind === 'like' || group.kind === 'comment_like' ? c.bg : 'none'} />
      </View>
    </View>
  );
}

function Row({ group, following }: { group: NotificationGroup; following: Set<string> }) {
  const c = useColors();
  const router = useRouter();
  const latest = group.latest;
  const names = actorNames(group);
  const text = notificationText(latest);
  const followBack =
    group.items.length === 1 &&
    (group.kind === 'follow' || group.kind === 'friend_request') &&
    !following.has(latest.actorId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${names} ${text}, ${shortAge(latest.createdAt)}${group.read ? '' : ', new'}`}
      onPress={() => router.push(notificationTarget(latest))}
      className="flex-row items-center gap-3 px-4 py-3 active:opacity-80"
      style={{ backgroundColor: group.read ? 'transparent' : withAlpha(c.accent, 0.07) }}
    >
      <Faces group={group} />
      <View className="flex-1">
        <Text numberOfLines={3} style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 20 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>{names}</Text> {text}{' '}
          <Text style={{ color: c.fgMuted, fontSize: 13 }}>{shortAge(latest.createdAt)}</Text>
        </Text>
      </View>
      {followBack ? <FollowButton compact personId={latest.actorId} name={latest.actorName} following={false} /> : null}
    </Pressable>
  );
}

/** What you got this week, in the colors the rest of the app uses for them. */
function Tally({ tally }: { tally: WeekTally }) {
  const c = useColors();
  const cells: { n: number; label: string; color: string }[] = [
    { n: tally.likes, label: tally.likes === 1 ? 'like' : 'likes', color: c.loved },
    { n: tally.followers, label: tally.followers === 1 ? 'new follower' : 'new followers', color: c.accent },
    { n: tally.comments, label: tally.comments === 1 ? 'comment' : 'comments', color: c.distance },
  ].filter((cell) => cell.n > 0);
  if (cells.length === 0) return null;
  return (
    <View
      accessibilityLabel={`This week: ${cells.map((cell) => `${cell.n} ${cell.label}`).join(', ')}`}
      style={{ marginHorizontal: 16, marginTop: 12, marginBottom: 4, padding: 16, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }}
    >
      <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 12, letterSpacing: 0.4 }}>THIS WEEK</Text>
      <View style={{ flexDirection: 'row', gap: 20, marginTop: 8 }}>
        {cells.map((cell) => (
          <View key={cell.label}>
            <Text style={{ color: cell.color, fontSize: 28, ...numericStyle('semibold') }}>{cell.n}</Text>
            <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 13 }}>{cell.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function List() {
  const c = useColors();
  const { notifications, loading, refreshing, error, refetch, markRead } = useNotifications();
  const hasUnread = notifications.some((n) => !n.read);
  const { ids: following } = useMyFollowing();
  // Built from the list as fetched, so rows stay under New until you leave.
  const sections = useMemo(() => sectionNotifications(notifications), [notifications]);
  const tally = useMemo(() => weekTally(notifications), [notifications]);
  const marked = useRef(false);

  // Rows stay highlighted while you look; they're marked read as you leave.
  useEffect(() => {
    if (hasUnread) marked.current = false;
  }, [hasUnread]);
  useFocusEffect(
    useCallback(
      () => () => {
        if (!marked.current && hasUnread) {
          marked.current = true;
          markRead();
        }
      },
      [hasUnread, markRead],
    ),
  );

  if (loading) {
    return (
      <View className="px-4 pt-4">
        <Skeleton shape="row" count={5} />
      </View>
    );
  }
  if (error) {
    return (
      <View className="gap-2 px-4 pt-6">
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>{error}</Text>
        <SecondaryButton compact label="Try again" onPress={() => void refetch()} />
      </View>
    );
  }
  return (
    <SectionList
      sections={sections.map((section) => ({ title: section.title, data: section.groups }))}
      keyExtractor={(group) => group.id}
      renderItem={({ item }) => <Row group={item} following={following} />}
      renderSectionHeader={({ section }) => (
        <Text
          accessibilityRole="header"
          style={{ color: c.fg, fontFamily: fonts.display, fontSize: 17, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, backgroundColor: c.bg }}
        >
          {section.title}
        </Text>
      )}
      ListHeaderComponent={<Tally tally={tally} />}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refetch()} tintColor={c.fgMuted} />}
      ListEmptyComponent={
        <View className="px-6 pt-16">
          <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 19, textAlign: 'center' }}>Nothing yet</Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 6, textAlign: 'center' }}>
            Likes, comments, new followers and who passed you this week show up here.
          </Text>
        </View>
      }
      contentContainerStyle={{ paddingBottom: 32 }}
    />
  );
}

/** The bell: friend requests, joins, likes, comments and "passed you". */
export default function NotificationsScreen() {
  return (
    <View className="flex-1 bg-bg">
      <SignInGate why="see your notifications">{() => <List />}</SignInGate>
    </View>
  );
}
