import * as Linking from 'expo-linking';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('expo-linking', () => ({ openURL: jest.fn(() => Promise.resolve()) }));

import CreditsScreen from '@/app/credits';

it('credits every source of trail data, each with a link', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<CreditsScreen />);
  });
  for (const [label, host] of [
    ['© OpenStreetMap contributors, Trail lines, waterfalls and difficulty grades · Open Database License', 'www.openstreetmap.org'],
    ['USGS Geographic Names Information System, Names of summits, lakes and waterfalls · public domain', 'www.usgs.gov'],
    ['Wikidata, Which places are well known · CC0', 'www.wikidata.org'],
  ] as const) {
    const link = tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
    act(() => link.props.onPress());
    expect(new URL(jest.mocked(Linking.openURL).mock.lastCall![0]).host).toBe(host);
  }
});
