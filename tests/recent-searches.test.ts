import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let authListener: ((event: string) => void) | undefined;
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string) => void) => {
        authListener = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    },
  },
}));

import { queryClient } from '@/lib/queryClient';
import { useRecentSearches, wipeRecentSearches } from '@/stores/recentSearchStore';

const KEY = 'apex-recent-searches';
const { getState } = useRecentSearches;

beforeEach(async () => {
  await AsyncStorage.clear();
  useRecentSearches.setState({ items: [] });
});

describe('recent searches', () => {
  it('keeps the newest first, at most 8', () => {
    for (let i = 1; i <= 10; i++) getState().add(`trail ${i}`);
    expect(getState().items).toEqual(['trail 10', 'trail 9', 'trail 8', 'trail 7', 'trail 6', 'trail 5', 'trail 4', 'trail 3']);
  });

  it('moves a repeat to the top ignoring case, with the newest spelling', () => {
    getState().add('Denver');
    getState().add('Boulder');
    getState().add('denver');
    expect(getState().items).toEqual(['denver', 'Boulder']);
  });

  it('trims, collapses spaces, caps at 60, ignores under 3 characters', () => {
    getState().add('  Twin   Falls  ');
    getState().add('ab');
    getState().add('  a ');
    getState().add('x'.repeat(80));
    expect(getState().items).toEqual(['x'.repeat(60), 'Twin Falls']);
  });

  it('never keeps half an emoji at the cut', () => {
    getState().add(`${'x'.repeat(59)}🏔️`);
    getState().add(`${'y'.repeat(57)}👨‍👩‍👧`);
    expect(getState().items).toEqual(['y'.repeat(57), 'x'.repeat(59)]);
  });

  it('removes ignoring case, and clears', () => {
    getState().add('Denver');
    getState().add('Boulder');
    getState().remove('DENVER');
    expect(getState().items).toEqual(['Boulder']);
    getState().add('Twin Falls');
    getState().remove('  twin   falls ');
    expect(getState().items).toEqual(['Boulder']);
    getState().clear();
    expect(getState().items).toEqual([]);
  });

  it('saves text only, under the right key', async () => {
    getState().add('Waterfalls near me');
    await new Promise((r) => setTimeout(r, 0));
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) as string);
    expect(saved.version).toBe(1);
    expect(saved.state).toEqual({ items: ['Waterfalls near me'] });
  });

  it('is empty in memory and on disk after SIGNED_OUT', async () => {
    getState().add('Denver');
    await new Promise((r) => setTimeout(r, 0));
    authListener?.('SIGNED_OUT');
    await new Promise((r) => setTimeout(r, 0));
    expect(getState().items).toEqual([]);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });

  it('ignores other auth events', () => {
    getState().add('Denver');
    authListener?.('TOKEN_REFRESHED');
    expect(getState().items).toEqual(['Denver']);
  });

  it('does not bring the old account back when sign-out beats loading', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: { items: ['Old account'] }, version: 1 }));
    const p = useRecentSearches.persist.rehydrate();
    authListener?.('SIGNED_OUT');
    await p;
    await new Promise((r) => setTimeout(r, 0));
    expect(getState().items).toEqual([]);
    expect((await AsyncStorage.getItem(KEY)) ?? '').not.toContain('Old account');
  });

  it('keeps a search made before the saved ones have loaded, in memory and on disk', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: { items: ['Denver', 'Boulder'] }, version: 1 }));
    const loading = useRecentSearches.persist.rehydrate();
    getState().add('Moab');
    getState().add('boulder');
    await loading;
    await new Promise((r) => setTimeout(r, 0));
    expect(getState().items).toEqual(['boulder', 'Moab', 'Denver']);
    expect(JSON.parse((await AsyncStorage.getItem(KEY)) as string).state.items).toEqual(['boulder', 'Moab', 'Denver']);
  });

  it('after a sign-out that beat loading, keeps only what was searched since', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: { items: ['Old account'] }, version: 1 }));
    const loading = useRecentSearches.persist.rehydrate();
    authListener?.('SIGNED_OUT');
    getState().add('Moab');
    await loading;
    await new Promise((r) => setTimeout(r, 0));
    expect(getState().items).toEqual(['Moab']);
    expect(JSON.parse((await AsyncStorage.getItem(KEY)) as string).state.items).toEqual(['Moab']);
  });

  it('a failed removal on sign-out is not an unhandled error, and the saved list is still empty', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    getState().add('Denver');
    jest.mocked(AsyncStorage.removeItem).mockRejectedValueOnce(new Error('disk'));
    wipeRecentSearches();
    await new Promise((r) => setTimeout(r, 10));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(JSON.parse((await AsyncStorage.getItem(KEY)) as string).state.items).toEqual([]);
  });

  it('sign-out finishes when the saved answers can’t be removed', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    queryClient.setQueryData(['trail', 'a'], 'theirs');
    getState().add('Denver');
    const removed: string[] = [];
    const working = jest.mocked(AsyncStorage.removeItem).getMockImplementation();
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
      removed.push(key);
      throw new Error('disk');
    });
    expect(() => authListener?.('SIGNED_OUT')).not.toThrow();
    await new Promise((r) => setTimeout(r, 10));
    process.off('unhandledRejection', unhandled);
    jest.mocked(AsyncStorage.removeItem).mockImplementation(working);
    expect(removed).toContain(KEY);
    expect(removed.length).toBeGreaterThan(1); // the query cache's own key too
    expect(unhandled).not.toHaveBeenCalled();
    expect([queryClient.getQueryData(['trail', 'a']), getState().items]).toEqual([undefined, []]);
  });

  it('loads saved items, and survives a corrupt value', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: { items: ['Denver', 7, 'ab'] }, version: 1 }));
    await useRecentSearches.persist.rehydrate();
    expect(getState().items).toEqual([]);
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: { items: ['Denver', 'Boulder'] }, version: 1 }));
    await useRecentSearches.persist.rehydrate();
    expect(getState().items).toEqual(['Denver', 'Boulder']);
    await AsyncStorage.setItem(KEY, '{not json');
    await expect(useRecentSearches.persist.rehydrate()).resolves.not.toThrow();
    expect(Array.isArray(getState().items)).toBe(true);
  });
});
