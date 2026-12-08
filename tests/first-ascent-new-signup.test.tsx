import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

import { useFirstAscent } from '@/hooks/useFirstAscent';

// The roster was fetched before the new hiker signed up; their own row has #7.
const ROSTER = [{ id: 'old', ascent_no: 1 }];
const OWN: Record<string, number> = { newbie: 7 };

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: (cols: string) => ({
        not: async () => ({ data: ROSTER, error: null }),
        eq: (_col: string, id: string) => ({
          maybeSingle: async () => ({ data: cols === 'ascent_no' && id in OWN ? { ascent_no: OWN[id] } : null, error: null }),
        }),
      }),
    }),
  },
}));

function Badge({ id }: { id: string }) {
  const n = useFirstAscent(id);
  return <Text>{n == null ? 'none' : `#${n}`}</Text>;
}

it('shows a badge for someone who signed up after the roster was loaded', async () => {
  const client = new QueryClient();
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <Badge id="old" />
        <Badge id="newbie" />
        <Badge id="nobody" />
      </QueryClientProvider>,
    );
  });
  // The roster loads first, then the missing person is asked for.
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  const shown = tree.root.findAllByType(Text).map((n) => n.props.children);
  expect(shown).toEqual(['#1', '#7', 'none']);
});
