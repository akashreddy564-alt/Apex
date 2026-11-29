import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

let mockReduceMotion = true;
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return { ...mock, useReducedMotion: () => mockReduceMotion };
});

import { FirstAscentBadge } from '@/components/profile/FirstAscentBadge';
import { ascentA11yLabel } from '@/lib/firstAscent';

jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ ready: true, session: { user: { id: 'me' } }, configured: false, email: null }),
}));

jest.mock('@/hooks/useFirstAscent', () => ({
  useFirstAscent: (id: string | null | undefined) => (id === 'me' || id === 'other' ? 7 : null),
}));

const seenKey = (id: string) => `apex-first-ascent-seen:${id}`;

const memory = new Map<string, string>();
let held: ((value: string | null) => void) | null = null;
let holdReads = false;

function texts(tree: ReactTestRenderer): string {
  return tree.root
    .findAll((node) => node.type === Text)
    .map((node) => [node.props.children].flat().join(''))
    .join(' | ');
}

function strokes(tree: ReactTestRenderer): number {
  return tree.root.findAll((node) => typeof node.props?.strokeDasharray === 'string').length;
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });
}

beforeEach(() => {
  mockReduceMotion = true;
  holdReads = false;
  held = null;
  memory.clear();
  jest.spyOn(AsyncStorage, 'getItem').mockImplementation((key) => {
    if (holdReads) return new Promise((resolve) => {
      held = resolve;
    });
    return Promise.resolve(memory.get(key) ?? null);
  });
  jest.spyOn(AsyncStorage, 'setItem').mockImplementation(async (key, value) => {
    memory.set(key, value);
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('shows the settled badge for someone else and does not remember an unlock', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstAscentBadge userId="other" size="lg" />);
  });
  await flush();
  expect(texts(tree)).toContain('FIRST ASCENT | #007');
  expect(tree.root.findByProps({ accessibilityLabel: ascentA11yLabel(7) })).toBeTruthy();
  expect(strokes(tree)).toBe(0);
  expect(memory.has(seenKey('other'))).toBe(false);
});

it('keeps the settled badge visible while the seen-flag read is still pending', async () => {
  holdReads = true;
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstAscentBadge userId="me" size="lg" />);
  });
  expect(texts(tree)).toContain('FIRST ASCENT | #007');
  expect(tree.root.findByProps({ accessibilityLabel: ascentA11yLabel(7) })).toBeTruthy();
  expect(strokes(tree)).toBe(0);
  await act(async () => {
    held?.('1');
  });
  await flush();
  expect(texts(tree)).toContain('FIRST ASCENT | #007');
  expect(strokes(tree)).toBe(0);
});

it('stays settled when the seen-flag read fails', async () => {
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(new Error('storage'));
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstAscentBadge userId="me" size="sm" />);
  });
  await flush();
  expect(texts(tree)).toContain('FIRST ASCENT');
  expect(texts(tree)).toContain('#007');
  expect(strokes(tree)).toBe(0);
  expect(memory.has(seenKey('me'))).toBe(false);
});

it('draws once for this hiker, then stays settled', async () => {
  mockReduceMotion = false;
  jest.useFakeTimers();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<FirstAscentBadge userId="me" size="lg" />);
  });
  await act(async () => {
    await Promise.resolve();
  });
  expect(strokes(tree)).toBeGreaterThan(0);
  expect(texts(tree)).toContain('FIRST ASCENT');
  expect(memory.get(seenKey('me'))).toBe('1');

  await act(async () => {
    jest.advanceTimersByTime(1200);
  });
  expect(strokes(tree)).toBe(0);
  expect(texts(tree)).toContain('FIRST ASCENT | #007');

  await act(async () => {
    tree.unmount();
  });
  await act(async () => {
    tree = create(<FirstAscentBadge userId="me" size="lg" />);
  });
  await act(async () => {
    await Promise.resolve();
  });
  expect(strokes(tree)).toBe(0);
  expect(texts(tree)).toContain('FIRST ASCENT | #007');
});
