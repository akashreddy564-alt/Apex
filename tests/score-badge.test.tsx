import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { ScoreBadge } from '@/components/score/ScoreBadge';
import type { ScoreStyle } from '@/lib/appearance';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it.each<ScoreStyle>(['number', 'peak', 'blaze'])('%s badge shows the score at both sizes', (style) => {
  for (const size of ['lg', 'sm'] as const) {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<ScoreBadge bucket="loved" score={9.43} style={style} size={size} />);
    });
    expect(tree.root.findAllByType(Text).map((node) => String([node.props.children].flat().join('')))).toContain('9.43');
  }
});
