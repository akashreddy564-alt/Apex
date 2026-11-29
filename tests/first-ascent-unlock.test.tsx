import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { FirstAscentBadge } from '@/components/profile/FirstAscentBadge';
import { ascentA11yLabel } from '@/lib/firstAscent';

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ ready: true, session: { user: { id: 'me' } }, configured: false, email: null }),
}));

jest.mock('@/hooks/useFirstAscent', () => ({
  useFirstAscent: (id: string | null | undefined) => (id === 'me' || id === 'other' ? 7 : null),
}));

const seenKey = (id: string) => `apex-first-ascent-seen:${id}`;

function texts(tree: ReactTestRenderer): string {
  return tree.root
    .findAll((node) => node.type === Text)
    .map((node) => [node.props.children].flat().join(''))
    .join(' | ');
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('shows the settled badge for someone else and does not remember an unlock', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstAscentBadge userId="other" size="lg" />);
  });
  await flush();
  expect(texts(tree)).toContain('FIRST ASCENT | #007');
  expect(tree.root.findByProps({ accessibilityLabel: ascentA11yLabel(7) })).toBeTruthy();
  expect(await AsyncStorage.getItem(seenKey('other'))).toBeNull();
});

it('shows the settled badge the first time under Reduce Motion and does not play it again', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstAscentBadge userId="me" size="sm" />);
  });
  await flush();
  expect(texts(tree)).toContain('FIRST ASCENT');
  expect(texts(tree)).toContain('#007');
  expect(tree.root.findByProps({ accessibilityLabel: ascentA11yLabel(7) })).toBeTruthy();
  expect(await AsyncStorage.getItem(seenKey('me'))).toBe('1');

  await act(async () => {
    tree.unmount();
  });
  await act(async () => {
    tree = create(<FirstAscentBadge userId="me" size="lg" />);
  });
  await flush();
  expect(texts(tree)).toContain('FIRST ASCENT | #007');
  expect(await AsyncStorage.getItem(seenKey('me'))).toBe('1');
});
