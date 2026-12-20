jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
let mockHasNative = true;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => (mockHasNative ? {} : null) }));

const mockWidget = { updateTimeline: jest.fn() };
jest.mock('@/widgets/Switchback', () => ({ __esModule: true, default: mockWidget }));

const mockSaved = new Set<string>();
const mockEnsure = jest.fn(async (name: string) => {
  mockSaved.add(name);
  return `file:///w/${name}`;
});
const mockPrune = jest.fn();
jest.mock('@/lib/widgetImages', () => ({
  ensureWidgetImage: (name: string, source: unknown) => mockEnsure(name, source),
  pruneWidgetImages: (prefix: string, keep: string[]) => mockPrune(prefix, keep),
  widgetImagePath: (name: string) => (mockSaved.has(name) ? `file:///w/${name}` : null),
}));

const flush = () => new Promise((resolve) => setImmediate(resolve));
const DAYS = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'];

describe('Switchback widget sync', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    mockSaved.clear();
    mockHasNative = true;
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(new Date(2026, 11, 20, 15, 15));
  });
  afterEach(() => jest.useRealTimers());

  function load() {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { useDailyStore } = require('@/stores/dailyStore') as typeof import('@/stores/dailyStore');
    const { startSwitchbackWidgetSync } = require('@/lib/switchbackWidgetSync') as typeof import('@/lib/switchbackWidgetSync');
    /* eslint-enable @typescript-eslint/no-require-imports */
    return { useDailyStore, startSwitchbackWidgetSync };
  }

  it('pushes a week on start, then again once the photos are saved', async () => {
    const { startSwitchbackWidgetSync } = load();
    const stop = startSwitchbackWidgetSync();
    expect(mockWidget.updateTimeline).toHaveBeenCalledTimes(1);
    expect(mockWidget.updateTimeline.mock.calls[0][0]).toHaveLength(7);
    expect(mockWidget.updateTimeline.mock.calls[0][0][0].props.photo).toBeUndefined();
    // iOS can't save null in a widget timeline.
    for (const entry of mockWidget.updateTimeline.mock.calls[0][0]) expect(Object.values(entry.props)).not.toContain(null);
    await flush();
    expect(mockEnsure.mock.calls.map((c) => c[0])).toEqual(DAYS.map((d) => `sb-${d}.jpg`));
    expect(mockPrune).toHaveBeenCalledWith(
      'sb-',
      DAYS.map((d) => `sb-${d}.jpg`),
    );
    // Saved puzzle state loading from storage may add a push in between.
    const calls = mockWidget.updateTimeline.mock.calls;
    expect(calls[calls.length - 1][0][0].props.photo).toBe('file:///w/sb-2026-12-20.jpg');
    stop();
  });

  it('pushes when today gets solved, and not when nothing changed', async () => {
    const { useDailyStore, startSwitchbackWidgetSync } = load();
    const stop = startSwitchbackWidgetSync();
    await flush();
    mockWidget.updateTimeline.mockClear();
    useDailyStore.getState().setDraft('peakline', null);
    expect(mockWidget.updateTimeline).not.toHaveBeenCalled();
    useDailyStore.getState().finish('trailwords', '2026-12-20', 17, 'low');
    expect(mockWidget.updateTimeline).toHaveBeenCalledTimes(1);
    expect(mockWidget.updateTimeline.mock.calls[0][0][0].props).toMatchObject({ solved: true, time: '0:17' });
    stop();
  });

  it('does nothing on a build without widgets', async () => {
    mockHasNative = false;
    const { startSwitchbackWidgetSync } = load();
    const stop = startSwitchbackWidgetSync();
    await flush();
    expect(mockWidget.updateTimeline).not.toHaveBeenCalled();
    expect(mockEnsure).not.toHaveBeenCalled();
    stop();
  });
});
