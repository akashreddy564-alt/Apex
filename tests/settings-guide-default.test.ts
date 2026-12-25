import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { useSettings } from '@/stores/settingsStore';

const reopen = async (state: object, version: number) => {
  await AsyncStorage.setItem('apex-settings', JSON.stringify({ state, version }));
  await useSettings.persist.rehydrate();
  return useSettings.getState();
};

it('turns the trail guide on for people who had the old "off" saved, and keeps every other choice', async () => {
  expect(await reopen({ appearance: 'dark', scoreStyle: 'peak', trailGuide: false }, 2)).toMatchObject({ appearance: 'dark', scoreStyle: 'peak', trailGuide: true });
});

it('leaves it off for someone who turns it off now', async () => {
  expect(await reopen({ appearance: 'light', scoreStyle: 'number', trailGuide: false }, 3)).toMatchObject({ trailGuide: false });
});
