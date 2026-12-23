import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text, View } from 'react-native';

import { FeedExample } from '@/components/opening/FeedStep';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

it('shows the example as your own post, marked as an example, and nothing on it can be tapped', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <FeedExample />
      </QueryClientProvider>,
    );
  });
  const words = tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).filter((x) => typeof x === 'string').join('')).join(' | ');
  expect(words).toContain('Example');
  expect(words).toContain('You');
  expect(words).toContain('Emerald Lake');
  expect(tree.root.findAllByType(View).some((v) => v.props.pointerEvents === 'none' && v.props.accessibilityElementsHidden)).toBe(true);
  act(() => tree.unmount());
});
