import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

import { shareFile } from '@/lib/shareFile';

let mockNative: object | null = null;
jest.mock('expo', () => ({ ...jest.requireActual('expo'), requireOptionalNativeModule: () => mockNative }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));

const options = { mimeType: 'image/png' };

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'ios';
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
});

it('leaves Save Image out on builds without the photo permission text', async () => {
  mockNative = null;
  await shareFile('/tmp/poster.png', options);
  expect(Share.share).toHaveBeenCalledWith(
    { url: 'file:///tmp/poster.png' },
    { excludedActivityTypes: ['com.apple.UIKit.activity.SaveToCameraRoll'] },
  );
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
});

it('offers everything on builds that have it', async () => {
  mockNative = {};
  await shareFile('file:///tmp/poster.png', options);
  expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///tmp/poster.png', options);
  expect(Share.share).not.toHaveBeenCalled();
});
