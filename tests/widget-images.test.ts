const mockFiles = new Map<string, true>();
const mockDownloads: string[] = [];
let mockDir: string | null = 'file:///group/ExpoWidgets/';
let mockFail = false;

jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'ExpoWidgets' && mockDir != null ? { widgetsDirectory: mockDir } : null,
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    name: string;
    constructor(...parts: (string | { uri: string })[]) {
      const [first, ...rest] = parts.map((p) => (typeof p === 'string' ? p : p.uri));
      this.uri = [first!.replace(/\/$/, ''), ...rest].join('/');
      this.name = this.uri.split('/').pop()!;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    copy(to: File) {
      mockFiles.set(to.uri, true);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    static async downloadFileAsync(url: string, to: File) {
      if (mockFail) throw new Error('offline');
      mockDownloads.push(url);
      mockFiles.set(to.uri, true);
      return to.uri;
    }
  }
  class Directory {
    uri: string;
    constructor(uri: string) {
      this.uri = uri.replace(/\/$/, '');
    }
    list() {
      return [...mockFiles.keys()].filter((u) => u.startsWith(this.uri + '/')).map((u) => new File(u));
    }
  }
  return { File, Directory };
});

jest.mock('expo-asset', () => ({
  Asset: { fromModule: () => ({ localUri: 'file:///bundle/goat.png', downloadAsync: async () => undefined }) },
}));

import { ensureWidgetImage, pruneWidgetImages, widgetImagePath } from '@/lib/widgetImages';

beforeEach(() => {
  mockFiles.clear();
  mockDownloads.length = 0;
  mockDir = 'file:///group/ExpoWidgets/';
  mockFail = false;
});

test('returns null when the widget extension is missing', async () => {
  mockDir = null;
  await expect(ensureWidgetImage('goat-ready.png', 7)).resolves.toBeNull();
  expect(widgetImagePath('goat-ready.png')).toBeNull();
});

test('copies a bundled asset once and returns the same URI after', async () => {
  const uri = await ensureWidgetImage('goat-ready.png', 7);
  expect(uri).toBe('file:///group/ExpoWidgets/goat-ready.png');
  await expect(ensureWidgetImage('goat-ready.png', 7)).resolves.toBe(uri);
  expect(widgetImagePath('goat-ready.png')).toBe(uri);
});

test('downloads a URL once', async () => {
  await ensureWidgetImage('sb-2026-12-20.jpg', 'https://x/a.jpg');
  await ensureWidgetImage('sb-2026-12-20.jpg', 'https://x/a.jpg');
  expect(mockDownloads).toEqual(['https://x/a.jpg']);
});

test('returns null when the download fails', async () => {
  mockFail = true;
  await expect(ensureWidgetImage('sb-2026-12-20.jpg', 'https://x/a.jpg')).resolves.toBeNull();
});

test('prunes files with a prefix that are not kept', async () => {
  await ensureWidgetImage('sb-2026-12-19.jpg', 'https://x/1.jpg');
  await ensureWidgetImage('sb-2026-12-20.jpg', 'https://x/2.jpg');
  await ensureWidgetImage('goat-ready.png', 7);
  pruneWidgetImages('sb-', ['sb-2026-12-20.jpg']);
  expect(widgetImagePath('sb-2026-12-19.jpg')).toBeNull();
  expect(widgetImagePath('sb-2026-12-20.jpg')).not.toBeNull();
  expect(widgetImagePath('goat-ready.png')).not.toBeNull();
});
