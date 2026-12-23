import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { PostCard } from '@/components/feed/PostCard';
import { useColors } from '@/hooks/useColors';
import { exampleFeedPost } from '@/lib/exampleFeedPost';
import { cardStyle, fonts } from '@/theme/tokens';

const nothing = () => undefined;

/**
 * What a hike looks like on the feed, before there's an account to have one.
 * The real post card, tagged as an example and posted by "You", so nobody on it
 * is made up. It can't be tapped: there's nothing behind it yet.
 */
export function FeedExample() {
  const c = useColors();
  const post = useMemo(() => exampleFeedPost(), []);
  if (!post) return null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Example post: you hiked ${post.trailName}, with its route, your score and your note.`}
      style={{ ...cardStyle(c), padding: 16 }}
    >
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ alignSelf: 'flex-start', marginBottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.raised }}>
          <Text style={{ color: c.fg2, fontFamily: fonts.uiSemibold, fontSize: 12 }}>Example</Text>
        </View>
        <PostCard post={post} mine={[]} onLike={nothing} />
      </View>
    </View>
  );
}
