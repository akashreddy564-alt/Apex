import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return { ...mock, useReducedMotion: () => true };
});
jest.mock('lucide-react-native', () => ({ Mountain: () => null }));
jest.mock('@/components/motion', () => {
  const { Pressable } = require('react-native');
  return { haptics: { success() {}, select() {}, tapMedium() {} }, PressScale: Pressable };
});
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ ready: true, session: { user: { id: 'me' } }, configured: false, email: null }),
}));
jest.mock('@/hooks/useFirstAscent', () => ({ useFirstAscent: (id: string | null) => (id === 'me' ? 7 : null) }));

import { FirstAscentReveal } from '@/components/profile/FirstAscentReveal';

const memory = new Map<string, string>();
const KEY = 'apex-first-ascent-reveal:me';

function texts(tree: ReactTestRenderer): string {
  return tree.root
    .findAll((n) => n.type === Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' | ');
}

async function settle(ms = 800) {
  await act(async () => {
    await new Promise((r) => setImmediate(r));
    jest.advanceTimersByTime(ms);
    await new Promise((r) => setImmediate(r));
  });
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setImmediate'] });
  memory.clear();
  jest.spyOn(AsyncStorage, 'getItem').mockImplementation(async (k) => memory.get(k) ?? null);
  jest.spyOn(AsyncStorage, 'setItem').mockImplementation(async (k, v) => {
    memory.set(k, v);
  });
});
afterEach(() => jest.useRealTimers());

it('reveals the number once, settled under Reduce Motion, and remembers it', async () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<FirstAscentReveal blocked={false} />);
  });
  // Read the seen flag, then the short delay before it opens.
  await settle(0);
  await settle(800);
  await settle(0);
  expect(texts(tree)).toContain('#007');
  expect(memory.get(KEY)).toBe('1');
});

it('waits while something else is on screen', async () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<FirstAscentReveal blocked />);
  });
  await settle();
  expect(texts(tree)).toBe('');
  expect(memory.has(KEY)).toBe(false);
});

it('stays away once seen', async () => {
  memory.set(KEY, '1');
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<FirstAscentReveal blocked={false} />);
  });
  await settle();
  expect(texts(tree)).toBe('');
});

it('stays closed after Wear it, even when time passes', async () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<FirstAscentReveal blocked={false} />);
  });
  await settle(0);
  await settle(800);
  await settle(0);
  expect(texts(tree)).toContain('#007');
  const wear = tree.root.find((n) => n.props.accessibilityLabel === 'Wear it' && typeof n.props.onPress === 'function');
  act(() => wear.props.onPress());
  await settle(5000);
  await settle(5000);
  expect(texts(tree)).toBe('');
});
