import { requireOptionalNativeModule } from 'expo';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

const SAVE_TO_PHOTOS = 'com.apple.UIKit.activity.SaveToCameraRoll';

/**
 * Opens the share sheet for one file. iOS closes an app that saves to Photos
 * without the permission text, and builds 21 and older don't have it, so there
 * the sheet leaves out Save Image. The text and the screenshot listener ship in
 * the same store build, so the listener's module tells the builds apart.
 */
export async function shareFile(uri: string, options: Sharing.SharingOptions): Promise<void> {
  if (Platform.OS === 'ios' && requireOptionalNativeModule('ExpoScreenCapture') === null) {
    const url = uri.startsWith('/') ? `file://${uri}` : uri;
    await Share.share({ url }, { excludedActivityTypes: [SAVE_TO_PHOTOS] });
    return;
  }
  await Sharing.shareAsync(uri, options);
}
