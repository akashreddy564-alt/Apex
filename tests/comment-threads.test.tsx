import { Alert, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CommentBox, CommentThreads, useCommentDraft, type ThreadComment } from '@/components/feed/CommentThreads';
import { peakScale } from '@/components/feed/FeedPeaks';

jest.mock('@/lib/feed', () => ({ COMMENT_MAX: 500 }));
jest.mock('@/components/social/Avatar', () => ({ Avatar: () => null }));
jest.mock('@/components/motion', () => ({ haptics: { tapLight: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const at = '2026-12-27T10:00:00Z';
const row = (id: string, name: string, extra: Partial<ThreadComment> = {}): ThreadComment => ({
  id, userId: `u-${name}`, displayName: name, body: `${name} says`, createdAt: at, parentId: null, likeCount: 0, liked: false, ...extra,
});
const list = [row('a', 'Jordan', { likeCount: 4, liked: true }), row('b', 'Sam'), row('a1', 'Maya', { parentId: 'a' })];
const add = jest.fn();
const like = jest.fn();
const remove = jest.fn();

function Page({ comments = list, uid = 'u-Maya', ownsPost = false }: { comments?: ThreadComment[]; uid?: string; ownsPost?: boolean }) {
  const form = useCommentDraft(comments, add);
  return (
    <>
      <CommentThreads comments={comments} uid={uid} ownsPost={ownsPost} onLike={like} onReply={form.reply} onDelete={remove} onMore={jest.fn()} />
      <CommentBox form={form} autoFocus={false} />
    </>
  );
}
const render = (el: JSX.Element) => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(el); });
  return tree;
};
const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = (tree: ReactTestRenderer, label: string) => act(() => byLabel(tree, label)!.props.onPress());

beforeEach(() => jest.clearAllMocks());

it('shows replies straight after the comment they answer', () => {
  const tree = render(<Page />);
  const order = tree.root
    .findAll((n) => String(n.props.accessibilityLabel).startsWith('Reply to ') && typeof n.props.onPress === 'function')
    .map((n) => n.props.accessibilityLabel);
  expect([...new Set(order)]).toEqual(['Reply to Jordan', 'Reply to Maya', 'Reply to Sam']);
});

it('sends a reply to the comment tapped, then goes back to ordinary comments', () => {
  const tree = render(<Page />);
  press(tree, 'Reply to Maya');
  const input = () => tree.root.findByType(TextInput);
  expect(input().props.placeholder).toBe('Write a reply');
  act(() => input().props.onChangeText('Same here'));
  press(tree, 'Post reply');
  expect(add).toHaveBeenCalledWith('Same here', list[2]);
  expect(input().props.placeholder).toBe('Add a comment');
});

it('becomes an ordinary comment when cancelled, or when the comment goes away', () => {
  const tree = render(<Page />);
  const write = () => act(() => tree.root.findByType(TextInput).props.onChangeText('Hi'));
  press(tree, 'Reply to Sam');
  press(tree, 'Stop replying');
  write();
  press(tree, 'Post comment');
  expect(add).toHaveBeenLastCalledWith('Hi', undefined);
  press(tree, 'Reply to Sam');
  act(() => tree.update(<Page comments={[list[0]!, list[2]!]} />));
  write();
  press(tree, 'Post comment');
  expect(add).toHaveBeenLastCalledWith('Hi', undefined);
});

it('likes a comment and says its count', () => {
  const tree = render(<Page />);
  press(tree, 'Unlike Jordan’s comment, 4');
  expect(like).toHaveBeenCalledWith(list[0]);
  expect(byLabel(tree, 'Like Sam’s comment')).toBeTruthy();
});

it('lets you delete your own, or any on your post, and warns about replies', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const count = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === 'Delete comment' && typeof n.type !== 'string' && typeof n.props.onPress === 'function').length;
  const mine = count(render(<Page />));
  const tree = render(<Page ownsPost />);
  expect(count(tree)).toBe(mine * 3);
  press(tree, 'Delete comment');
  expect(alert.mock.calls[0]![1]).toBe('Its reply goes too.');
  act(() => alert.mock.calls[0]![2]![1]!.onPress!());
  expect(remove).toHaveBeenCalledWith('a');
});

it('can’t like or answer a comment still sending', () => {
  const tree = render(<Page comments={[row('local-1', 'Maya', { pending: true })]} />);
  expect(byLabel(tree, 'Reply to Maya')).toBeUndefined();
  expect(byLabel(tree, 'Like Maya’s comment')).toBeUndefined();
});

it('draws no peaks when the buttons leave too little room', () => {
  expect(peakScale(140)).toBe(1);
  expect(peakScale(104)).toBe(1);
  expect(peakScale(94)).toBeCloseTo(0.904, 2);
  expect(peakScale(74)).toBeCloseTo(0.712, 2);
  expect(peakScale(70)).toBe(0);
});
