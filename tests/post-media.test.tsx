import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView, Text } from 'react-native';

import { PostCard } from '@/components/feed/PostCard';
import { exampleFeedPost } from '@/lib/exampleFeedPost';
import type { FeedPost } from '@/lib/postRules';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/feed/LikersSheet', () => ({ LikersSheet: () => null }));
jest.mock('@/components/social/Avatar', () => ({ Avatar: () => null }));
jest.mock('@/components/profile/FirstAscentBadge', () => ({ FirstAscentBadge: () => null }));
jest.mock('@/hooks/useMyListOrder', () => ({ useMyRank: () => () => null }));

/** A friend's second hike: three photos, second of two Fine trails. */
const post: FeedPost = {
  ...exampleFeedPost()!,
  isMine: false,
  authorId: 'friend',
  displayName: 'Sam Lee',
  photos: ['file:///a.jpg', 'file:///b.jpg', 'file:///c.jpg'],
  bucket: 'fine',
  score: 4.75,
  bucketSize: 2,
  listRank: 2,
  listSize: 2,
  aboveTrailName: 'Mount Si',
};

function render(props: Partial<React.ComponentProps<typeof PostCard>>): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<PostCard post={post} mine={[]} onLike={jest.fn()} onOpen={jest.fn()} {...props} />);
  });
  // The strip waits for the card's width.
  const card = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0]!;
  act(() => {
    for (let n: ReactTestInstance | null = card; n; n = n.parent) n.props.onLayout?.({ nativeEvent: { layout: { width: 358, height: 600 } } });
  });
  return tree;
}

const strip = (tree: ReactTestRenderer) => tree.root.findAll((n) => n.type === ScrollView && n.props.pagingEnabled)[0]!;

describe.each([
  ['in the feed', {}],
  ['on a person’s page', { inCard: true }],
  ['on the opened post', { full: true }],
])('photo strip %s', (_where, props) => {
  it('can be swiped: nothing around it claims the touch', () => {
    const scroller = strip(render(props));
    expect(scroller.props.scrollEnabled).toBe(true);
    // On iOS a scroll view inside a view that is the JS responder refuses to
    // scroll (RCTScrollViewComponentView _shouldDisableScrollInteraction).
    const claims: string[] = [];
    for (let n = scroller.parent; n; n = n.parent) {
      for (const key of ['onStartShouldSetResponder', 'onStartShouldSetResponderCapture', 'onMoveShouldSetResponder', 'onMoveShouldSetResponderCapture']) {
        if (n.props[key]) claims.push(key);
      }
    }
    expect(claims).toEqual([]);
  });
});

it('a friend’s second hike shows its score and its place', () => {
  const shown = render({}).root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  expect(shown).toContain('4.75');
  expect(shown).toContain('#2 of 2 · just below Mount Si');
});
