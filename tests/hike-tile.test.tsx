import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { HikeTile } from '@/components/ranking/HikeTile';

jest.mock('expo-image', () => ({ Image: (props: { accessibilityLabel?: string }) => { const { Text: T } = require('react-native'); return <T>{props.accessibilityLabel}</T>; } }));
jest.mock('lucide-react-native', () => ({ Mountain: () => null }));

const NONE = { origin: 'none', coordinates: [], credit: null, elevation: null } as never;

function render(node: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
}

it('shows your photo when the hike has one', () => {
  expect(render(<HikeTile photo="file:///hike.jpg" shape={NONE} seed="t1" place="Hoonah, AK" />)).toContain('Hike photo');
});

it('shows a topo card with the town when there is no photo and no route', () => {
  const shown = render(<HikeTile photo={null} shape={NONE} seed="t1" place="Hoonah, AK" />);
  expect(shown).toEqual(expect.arrayContaining(['Hoonah', 'AK']));
  expect(shown).not.toContain('No route');
});
