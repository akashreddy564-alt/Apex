import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { useSettings } from '@/stores/settingsStore';

const reopen = async (state: object, version: number) => {
  await AsyncStorage.setItem('apex-settings', JSON.stringify({ state, version }));
  await useSettings.persist.rehydrate();
  return useSettings.getState();
};

it('turns the trail guide off once for phones that had it on by default, and keeps every other choice', async () => {
  expect(await reopen({ appearance: 'dark', scoreStyle: 'peak', trailGuide: true }, 3)).toMatchObject({ appearance: 'dark', scoreStyle: 'peak', trailGuide: false });
});

it.each([true, false])('keeps %s when the hiker chose it after that', async (trailGuide) => {
  expect(await reopen({ appearance: 'light', scoreStyle: 'number', trailGuide }, 4)).toMatchObject({ trailGuide });
});
