import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { RankingsList } from '@/components/ranking/RankingsList';
import { markRankArrival, useRankArrival } from '@/components/ranking/rankArrival';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import type { Bucket } from '@/lib/ranking';
import { unrankedHikes } from '@/lib/unrankedHikes';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('lucide-react-native', () => ({ ChevronRight: () => null, MapPin: () => null, Mountain: () => null, SlidersHorizontal: () => null, Trophy: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

function ranking(trailId: string, bucket: Bucket, position: string) {
  return {
    id: `r-${trailId}`,
    user_id: 'me',
    trail_id: trailId,
    hike_type: 'hike',
    bucket,
    position,
    score: 0,
    comparison_count: 0,
    updated_at: '',
  };
}

it('groups trails by bucket and scores every one, even alone in its bucket', () => {
  const trails = useTrailCache.getState().trails.slice(0, 4);
  act(() => {
    useRankingStore.getState().setRankings([
      ranking(trails[0]!.id, 'loved', 'a0'),
      ranking(trails[1]!.id, 'loved', 'a1'),
      ranking(trails[2]!.id, 'loved', 'a2'),
      ranking(trails[3]!.id, 'fine', 'a0'),
    ]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} />
      </QueryClientProvider>,
    );
  });
  const shown = tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  expect(shown.some((t) => t.startsWith('Loved'))).toBe(true);
  expect(shown.filter((t) => /^\d+\.\d\d$/.test(t))).toHaveLength(4);
  // The single Fine hike has its own score.
  expect(shown).toContain('5.50');
});

it('gives each row under the top three one reason naming its neighbours in the list', () => {
  const trails = useTrailCache.getState().trails.slice(0, 5);
  act(() => {
    useRankingStore.getState().setRankings([
      ranking(trails[0]!.id, 'loved', 'a0'),
      ranking(trails[1]!.id, 'loved', 'a1'),
      ranking(trails[2]!.id, 'loved', 'a2'),
      ranking(trails[3]!.id, 'loved', 'a3'),
      ranking(trails[4]!.id, 'fine', 'a0'),
    ]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} />
      </QueryClientProvider>,
    );
  });
  const shown = tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  const names = new Set(trails.map((t) => t.name));
  // Every trail once, best first: three cards, then the rows.
  expect(shown.filter((t) => names.has(t))).toEqual(trails.map((t) => t.name));
  expect(shown.filter((t) => /^(Above|Below) /.test(t))).toEqual([
    `Above ${trails[4]!.name}, below ${trails[2]!.name}`,
    `Below ${trails[3]!.name}`,
  ]);
});

it('shows the top three from the first ranked hike, with the other places open', () => {
  const trails = useTrailCache.getState().trails.slice(0, 1);
  act(() => {
    useRankingStore.getState().setRankings([ranking(trails[0]!.id, 'loved', 'a0')]);
  });
  const onOpenTrail = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={onOpenTrail} />
      </QueryClientProvider>,
    );
  });
  const shown = tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  expect(shown).toContain('Your top three');
  expect(shown).toContain('2 places open');
  for (const label of ['Number 2, still open', 'Number 3, still open']) {
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === label).length).toBeGreaterThan(0);
  }
  const first = tree.root.findAll((n) => String(n.props.accessibilityLabel).startsWith(`Number 1, ${trails[0]!.name}`) && typeof n.props.onPress === 'function')[0]!;
  act(() => first.props.onPress());
  expect(onOpenTrail).toHaveBeenCalledWith(trails[0]!.id);
});

it('shows no reason when a trail is ranked alone', () => {
  const trails = useTrailCache.getState().trails.slice(0, 1);
  act(() => {
    useRankingStore.getState().setRankings([ranking(trails[0]!.id, 'loved', 'a0')]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} />
      </QueryClientProvider>,
    );
  });
  const shown = tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  expect(shown.filter((t) => /^(Above|Below) /.test(t))).toHaveLength(0);
});

function ArrivalFlag() {
  return <Text>{useRankArrival() ?? 'none'}</Text>;
}

it('drops an arrival the current list is not showing', () => {
  const trails = useTrailCache.getState().trails.slice(0, 5);
  act(() => {
    useRankingStore.getState().setRankings([
      ranking(trails[0]!.id, 'loved', 'a0'),
      ranking(trails[1]!.id, 'loved', 'a1'),
      ranking(trails[2]!.id, 'loved', 'a2'),
      ranking(trails[3]!.id, 'loved', 'a3'),
      ranking(trails[4]!.id, 'fine', 'a0'),
    ]);
    markRankArrival('not-on-the-list');
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} />
        <ArrivalFlag />
      </QueryClientProvider>,
    );
  });
  const read = () => tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  expect(read()).toContain('none');

  act(() => {
    // Fourth: the top three stay up under every filter, this row doesn't.
    markRankArrival(trails[3]!.id);
  });
  const fine = tree.root.findByProps({ accessibilityLabel: 'Fine, 1' });
  act(() => {
    fine.props.onPress();
  });
  expect(read()).toContain('none');
  expect(tree.root.findByProps({ accessibilityLabel: 'Fine, 1' }).props.accessibilityState.selected).toBe(true);
  expect(tree.root.findAll((node) => node.props.accessibilityLabel === `Number 4, ${trails[3]!.name}`)).toHaveLength(0);
});

it('does not rise in or layout-animate a row under Reduce Motion', () => {
  const trails = useTrailCache.getState().trails.slice(0, 5);
  act(() => {
    useRankingStore.getState().setRankings([
      ranking(trails[0]!.id, 'loved', 'a0'),
      ranking(trails[1]!.id, 'loved', 'a1'),
      ranking(trails[2]!.id, 'loved', 'a2'),
      ranking(trails[3]!.id, 'fine', 'a0'),
      ranking(trails[4]!.id, 'fine', 'a1'),
    ]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} />
      </QueryClientProvider>,
    );
  });
  for (const trail of trails.slice(3)) {
    const row = tree.root.findByProps({ accessibilityLabel: `Number ${trails.indexOf(trail) + 1}, ${trail.name}` });
    expect(row.parent?.props.entering).toBeUndefined();
    expect(row.parent?.props.layout).toBeUndefined();
  }
});

it('counts on the chips match the rows: duplicate and unknown-trail rankings are not counted', () => {
  const trails = useTrailCache.getState().trails.slice(0, 2);
  act(() => {
    useRankingStore.getState().setRankings([
      ranking(trails[0]!.id, 'loved', 'a0'),
      // The same trail ranked again under another id (before and after sign-in).
      { ...ranking(trails[0]!.id, 'loved', 'a1'), id: 'r-dupe' },
      ranking(trails[1]!.id, 'loved', 'a2'),
      // A ranking whose trail this phone doesn't have.
      ranking('00000000-0000-4000-8000-000000000000', 'loved', 'a3'),
    ]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} />
      </QueryClientProvider>,
    );
  });
  // The chip and the view it renders both carry the role, so each label shows up more than once.
  const labels = [
    ...new Set(
      tree.root
        .findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.accessibilityLabel === 'string')
        .map((n) => n.props.accessibilityLabel as string),
    ),
  ];
  expect(labels).toEqual(['All, 2', 'Loved, 2']);
  // Two rows, and no empty stat dashes in any meta line.
  const shown = tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  expect(shown.filter((t) => /^\d+\.\d\d$/.test(t) || t === 'Loved').length).toBeGreaterThan(0);
  expect(shown.some((t) => t.includes('↑–') || t.includes('· –'))).toBe(false);
});

it('lists every logged trail: ranked ones in order, the rest under Not ranked yet with a Rank button', () => {
  const trails = useTrailCache.getState().trails.slice(0, 4);
  const logs = trails.map((t, i) => ({ id: `log-${i}`, trail_id: t.id, created_at: `2026-0${i + 1}-01T12:00:00Z` }));
  act(() => {
    useRankingStore.getState().setRankings([ranking(trails[0]!.id, 'loved', 'a0'), ranking(trails[1]!.id, 'fine', 'a0')]);
  });
  const unranked = unrankedHikes(logs, [trails[0]!.id, trails[1]!.id], trails);
  expect(unranked.map((u) => u.trailId)).toEqual([trails[3]!.id, trails[2]!.id]);
  const onRank = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} unranked={unranked} onRank={onRank} />
      </QueryClientProvider>,
    );
  });
  const shown = tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  expect(shown).toContain('NOT RANKED YET');
  // Ranked rows plus not-ranked rows is every trail in the Log.
  const named = new Set(shown.filter((t) => trails.some((tr) => tr.name === t)));
  expect(named.size).toBe(4);
  const rank = tree.root.findAll((n) => n.props.accessibilityLabel === `Rank ${trails[2]!.name}` && typeof n.props.onPress === 'function')[0]!;
  act(() => rank.props.onPress());
  expect(onRank).toHaveBeenCalledWith(expect.objectContaining({ trailId: trails[2]!.id, logId: 'log-2' }));
});

it('places hikes again under a filter without moving a score, and says the overall place', () => {
  const some = useTrailCache.getState().trails.slice(0, 5);
  const before = useTrailCache.getState().trails;
  // Two easy ones first, then three moderate.
  const sized = before.map((t) => {
    const i = some.findIndex((s) => s.id === t.id);
    return i < 0 ? t : { ...t, route_type: 'loop' as const, distance_km: i < 2 ? 2 : 7.242, elevation_gain_m: i < 2 ? 10 : 152.4 };
  });
  act(() => {
    useTrailCache.setState({ trails: sized });
    useRankingStore.getState().setRankings(some.map((t, i) => ranking(t.id, 'loved', `a${i}`)));
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <RankingsList onOpenTrail={() => {}} startLevel="1" startKey="1" />
      </QueryClientProvider>,
    );
  });
  const shown = () => tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
  const scores = () => shown().filter((t) => /^\d+\.\d\d$/.test(t));
  expect(shown()).toContain('#1 of 3 moderate hikes, #3 overall');
  // The cards at the top never change; the easy ones have no row below.
  expect(tree.root.findAll((n) => String(n.props.accessibilityLabel).includes('easiest')).length).toBe(0);
  const filtered = scores().slice(3);
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Clear the filter' && n.props.onPress)[0]!.props.onPress());
  expect(shown().some((t) => / overall$/.test(t))).toBe(false);
  expect(scores()).toHaveLength(5);
  expect(scores().slice(2)).toEqual(filtered);
  act(() => useTrailCache.setState({ trails: before }));
});
