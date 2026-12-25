/** The phone's intro: starts only when told to, finishes once, and a stall delays it instead of cutting it short. */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PeakIntro } from '@/components/opening/PeakIntro';
import { INTRO_DELAY_MS, INTRO_MS } from '@/lib/peakIntro';

type Frame = { timeSincePreviousFrame: number | null };
const mockClock = { active: false, onFrame: (_: Frame) => undefined as void };

jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return {
    ...mock,
    __esModule: true,
    default: mock.default,
    useReducedMotion: () => false,
    runOnJS: (fn: unknown) => fn,
    useFrameCallback: (cb: (f: Frame) => void) => {
      mockClock.onFrame = cb;
      return require('react').useRef({ setActive: (on: boolean) => { mockClock.active = on; } }).current;
    },
  };
});

jest.mock('@shopify/react-native-skia', () => ({
  Canvas: () => null,
  Path: () => null,
  Skia: {
    XYWHRect: () => ({}),
    PathBuilder: {
      Make: () => ({ addRect() {}, moveTo() {}, lineTo() {}, close() {}, detach: () => ({}) }),
    },
  },
}));

const FRAME = 1000 / 60;

function play(gaps: (number | null)[], onDone: jest.Mock) {
  act(() => {
    for (const gap of gaps) if (mockClock.active) mockClock.onFrame({ timeSincePreviousFrame: gap });
  });
  return onDone.mock.calls.length;
}

it('holds until play, then finishes once', () => {
  const onDone = jest.fn();
  let view!: ReactTestRenderer;
  act(() => {
    view = create(<PeakIntro play={false} onDone={onDone} />);
  });
  expect(mockClock.active).toBe(false);
  act(() => view.update(<PeakIntro play onDone={onDone} />));
  expect(mockClock.active).toBe(true);
  const frames = Math.ceil((INTRO_DELAY_MS + INTRO_MS) / FRAME);
  expect(play([null, ...Array(frames - 2).fill(FRAME)], onDone)).toBe(0);
  expect(play(Array(10).fill(FRAME), onDone)).toBe(1);
});

it('is not cut short by a two-second stall', () => {
  const onDone = jest.fn();
  act(() => {
    create(<PeakIntro play onDone={onDone} />);
  });
  expect(play([null, FRAME, 2000, FRAME], onDone)).toBe(0);
});
