import { QueryClient, QueryClientProvider, dehydrate, onlineManager } from '@tanstack/react-query';
import { Alert, Linking, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { typedPart } from '@/components/clubs/Answer';
import { dayLine, signupHost, sourceLine } from '@/lib/clubsApi';
import { EPHEMERAL } from '@/lib/queryClient';
import { useTrailCache } from '@/stores/trailCache';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
let mockUid: string | null = 'me';
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (f: () => void) => require('react').useEffect(f, [f]),
  Stack: { Screen: () => null },
}));
jest.mock('lucide-react-native', () => ({ ChevronRight: () => null, MapPin: () => null }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: mockUid ? { user: { id: mockUid } } : null }) }));
jest.mock('@/lib/catalogRemote', () => ({ ensureTrail: async (id: string) => ({ id }) }));
let mockGate = true;
jest.mock('@/components/social/SignInGate', () => ({ SignInGate: ({ children }: { children: (p: unknown) => unknown }) => (mockGate ? children({ id: 'me' }) : null) }));

type Answer = { data: unknown; error: { message: string; code?: string } | null };
const mockRpc = jest.fn<Promise<Answer>, [string, Record<string, unknown>]>();
jest.mock('@/lib/supabase', () => ({ supabase: { auth: { onAuthStateChange: jest.fn() }, rpc: (name: string, args: Record<string, unknown>) => mockRpc(name, args) } }));

/* eslint-disable @typescript-eslint/no-require-imports */
const Clubs = require('@/app/clubs/index').default as () => JSX.Element;
const Home = require('@/app/clubs/[slug]/index').default as () => JSX.Element;
const Outing = require('@/app/clubs/[slug]/outings/[id]').default as () => JSX.Element;
const MyHikes = require('@/app/my-hikes').default as () => JSX.Element;
/* eslint-enable @typescript-eslint/no-require-imports */

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const sums = { hikes: 2, route_m: 14000, participant_m: 0, told: 0 };
const home = {
  club: { id: 'c1', slug: 'lantern', name: 'Lantern Walkers', region: 'Virginia', about: '', today: '2026-12-31' },
  role: 'member', offered: false, next: null, recent: null, sums: { year: sums, all: sums }, to_answer: 0, routes: 0, shortlists: [], lead: null, admin: null,
};
const outing = {
  id: ID, title: 'Wednesday walk', hike_on: '2026-12-30', status: 'closed', version: 3, route_id: ID, route_name: 'Short loop', area: 'Park',
  distance_m: 7242, gain_m: 152, level: 1, pace: 'social', shape: 'loop', terrain: [], warnings: '', note: '', noted_on: null, signup_url: null, leads: false, took: null, felt: null,
  done: { as_planned: true, distance_m: 7242, gain_m: 152, route: { id: ID, name: 'Short loop' }, correction: null }, answer: null as unknown,
  club: { id: 'c1', slug: 'lantern', name: 'Lantern Walkers', today: '2026-12-31' },
};
let answers: Record<string, Answer | (() => Answer)>;
const ok = (data: unknown): Answer => ({ data, error: null });

let client: QueryClient;
let tree: ReactTestRenderer;
const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });
async function show(Screen: () => JSX.Element) {
  act(() => { tree = create(<QueryClientProvider client={client}><Screen /></QueryClientProvider>); });
  await settle();
}
const said = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(9).join('')).join(' | ');
async function tap(label: string) {
  const at = tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  if (!at) throw new Error(`No "${label}" in: ${said()}`);
  act(() => at.props.onPress());
  await settle();
}
const calls = (name: string) => mockRpc.mock.calls.filter((c) => c[0] === name);

beforeEach(() => {
  jest.clearAllMocks();
  mockUid = 'me';
  mockParams = { slug: 'lantern', id: ID };
  client = new QueryClient();
  answers = { club_home: ok(home), club_hike: ok(outing), my_history: ok([]), my_saved_routes: ok([]), my_clubs: ok({ clubs: [], requests: [], closed: [] }) };
  mockRpc.mockImplementation(async (name) => {
    const a = answers[name] ?? ok(null);
    return typeof a === 'function' ? a() : a;
  });
});
afterEach(() => { mockGate = true; onlineManager.setOnline(true); act(() => tree?.unmount()); client.clear(); });

it('never writes club data to the phone', async () => {
  expect(EPHEMERAL.has('clubs')).toBe(true);
  await show(Home);
  const keys = dehydrate(client).queries.map((q) => q.queryKey[0]);
  expect(keys.length).toBeGreaterThan(0);
  expect(keys.every((k) => EPHEMERAL.has(String(k)))).toBe(true);
});

it('takes the club down as soon as you’re no longer in it, or it can’t be checked', async () => {
  await show(Home);
  expect(said()).toContain('Lantern Walkers');
  answers.club_home = ok(null);
  await act(async () => { await client.invalidateQueries({ queryKey: ['clubs'] }); });
  await settle();
  expect(said()).not.toContain('Lantern Walkers');
  expect(said()).toContain('Nothing here for you');

  answers.club_home = ok(home);
  await act(async () => { await client.invalidateQueries({ queryKey: ['clubs'] }); });
  await settle();
  answers.club_home = { data: null, error: { message: 'Network request failed' } };
  await act(async () => { await client.invalidateQueries({ queryKey: ['clubs'] }); });
  await settle();
  expect(said()).not.toContain('Lantern Walkers');
  expect(said()).toContain('You’re offline');
});

it('takes the club down when the phone itself says it’s offline, and says so on a first visit too', async () => {
  await show(Home);
  answers.club_home = { data: null, error: { message: 'Network request failed' } };
  onlineManager.setOnline(false);
  await act(async () => { await client.invalidateQueries({ queryKey: ['clubs'] }); });
  await settle();
  expect(said()).not.toContain('Lantern Walkers');
  expect(said()).toContain('You’re offline');
  act(() => tree.unmount());
  client.clear();
  await show(Home);
  expect(said()).toContain('You’re offline');
  answers.club_home = ok(home);
  await tap('Try again');
  expect(said()).toContain('Lantern Walkers');
});

it('asks again by itself once the profile that was in the way loads', async () => {
  answers.club_home = { data: null, error: { message: 'Network request failed' } };
  mockGate = false;
  await show(Home);
  answers.club_home = ok(home);
  mockGate = true;
  act(() => tree.update(<QueryClientProvider client={client}><Home /></QueryClientProvider>));
  await settle();
  expect(said()).toContain('Lantern Walkers');
});

it('keeps nothing from a club after leaving it', async () => {
  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await show(Outing);
  expect(said()).toContain('Wednesday walk');
  act(() => tree.unmount());
  await show(Home);
  await tap('Leave this club');
  await act(async () => { ask.mock.calls[0]![2]![1]!.onPress!(); });
  await settle();
  act(() => tree.unmount());
  // The server hasn't answered yet, so anything shown would be left over.
  mockRpc.mockImplementation(() => new Promise(() => {}));
  await show(Outing);
  expect(said()).not.toContain('Wednesday walk');
});

it('drops what was opened from a club once the club says no', async () => {
  await show(Outing);
  act(() => tree.unmount());
  answers.club_home = ok(null);
  await show(Home);
  expect(client.getQueryCache().getAll().filter((q) => q.queryKey[2] === 'club_hike')).toHaveLength(0);
});

it('asks nothing when nobody is signed in, and never shows the last person’s clubs', async () => {
  await show(Home);
  act(() => tree.unmount());
  mockUid = null;
  mockRpc.mockClear();
  await show(Home);
  expect(mockRpc).not.toHaveBeenCalled();
  expect(said()).not.toContain('Lantern Walkers');
});

it('shows a request as waiting, not as joined', async () => {
  answers.my_clubs = ok({ clubs: [], closed: [], requests: [{ ref: 'AB12CD', state: 'pending' }] });
  await show(Clubs);
  expect(said()).toContain('Waiting for someone in the club to say yes');
  await tap('Take it back');
  expect(calls('withdraw_club_request')[0]![1]).toEqual({ p_ref: 'AB12CD' });
});

it('answers an outing in two taps, and sends it once', async () => {
  await show(Outing);
  await tap('I did the whole route, 4.5 mi');
  await tap('Yes');
  const save = tree.root.findAll((n) => n.props.accessibilityLabel === 'Save my answer' && typeof n.props.onPress === 'function')[0]!;
  act(() => { save.props.onPress(); save.props.onPress(); });
  await settle();
  expect(calls('answer_club_hike')).toHaveLength(1);
  expect(calls('answer_club_hike')[0]![1]).toEqual({ p_hike: ID, p_version: null, p: { attended: 'full', partial_m: null, again: 'yes', felt: null, reasons: [], note: '' } });
});

it('keeps what was typed when an answer can’t be sent, and doesn’t send it later', async () => {
  answers.answer_club_hike = { data: null, error: { message: 'Network request failed' } };
  await show(Outing);
  await tap('I did part of it');
  const miles = tree.root.findAll((n) => n.props.accessibilityLabel === 'About how many miles' && n.props.onChangeText)[0]!;
  act(() => miles.props.onChangeText('9'));
  await tap('Save my answer');
  expect(calls('answer_club_hike')).toHaveLength(0);
  expect(said()).toContain('up to 4.5 mi');
  act(() => miles.props.onChangeText('2.5'));
  await tap('Save my answer');
  expect(said()).toContain('Changes aren’t saved for later');
  expect(client.getMutationCache().getAll()).toHaveLength(0);
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'About how many miles')[0]!.props.value).toBe('2.5');
});

it('has the leader check an answer again after a correction', async () => {
  answers.club_hike = ok({ ...outing, answer: { attended: 'full', partial_m: null, again: 'yes', felt: null, reasons: [], note: null, version: 2, check: true }, done: { ...outing.done, correction: 'We turned back at the bridge' } });
  await show(Outing);
  expect(said()).toContain('We turned back at the bridge');
  await tap('Save my answer');
  expect(calls('answer_club_hike')[0]![1].p_version).toBe(2);
});

it('shows nothing when the outing belongs to another club’s address', async () => {
  mockParams = { slug: 'otter', id: ID };
  await show(Outing);
  expect(said()).toContain('Nothing here for you');
  act(() => tree.unmount());
  mockParams = { slug: 'lantern', id: 'not-an-id' };
  mockRpc.mockClear();
  await show(Outing);
  expect(calls('club_hike')).toHaveLength(0);
  expect(said()).toContain('Nothing here for you');
});

it('opens the website without any session in the link', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await show(Home);
  await tap('Continue on the web');
  expect(open).toHaveBeenCalledWith('https://hikeapex.com/clubs/lantern');
});

it('asks before leaving, and goes back to the list after', async () => {
  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await show(Home);
  await tap('Leave this club');
  expect(calls('leave_club')).toHaveLength(0);
  await act(async () => { ask.mock.calls[0]![2]![1]!.onPress!(); });
  await settle();
  expect(calls('leave_club')[0]![1]).toEqual({ p_club: 'c1' });
  expect(mockReplace).toHaveBeenCalledWith('/clubs');
});

it('closes an outing as planned only after asking, and only offers it to a leader once it’s over', async () => {
  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const open = { ...outing, status: 'published', done: null, leads: true };
  answers.club_hike = ok(open);
  await show(Outing);
  await tap('We walked it as planned');
  expect(calls('close_club_hike')).toHaveLength(0);
  await act(async () => { ask.mock.calls[0]![2]![1]!.onPress!(); });
  await settle();
  expect(calls('close_club_hike')[0]![1]).toEqual({ p_hike: ID, p_version: 3, p: { as_planned: true } });
  for (const not of [{ ...open, leads: false }, { ...open, hike_on: '2027-01-06' }]) {
    act(() => tree.unmount());
    client.clear();
    answers.club_hike = ok(not);
    await show(Outing);
    expect(said()).not.toContain('We walked it as planned');
  }
});

it('takes an answer back only after asking', async () => {
  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  answers.club_hike = ok({ ...outing, answer: { attended: 'full', partial_m: null, again: 'yes', felt: null, reasons: [], note: null, version: 1, check: false } });
  await show(Outing);
  await tap('Take it back');
  expect(calls('withdraw_answer')).toHaveLength(0);
  answers.club_hike = ok(outing);
  await act(async () => { ask.mock.calls[0]![2]![1]!.onPress!(); });
  await settle();
  expect(calls('withdraw_answer')[0]![1]).toEqual({ p_hike: ID });
  expect(said()).toContain('Were you there?');
});

it('ranks an import once its trail is known, as one past hike', async () => {
  const ask = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const row = { source: 'import', provider: 'garmin', hiked_on: '2026-05-02', distance_m: 8046.72, gain_m: 200 };
  answers.my_history = ok([{ ...row, id: 'i1', title: 'Ridge', trail_id: 't1' }, { ...row, id: 'i2', title: 'Somewhere', trail_id: null }]);
  answers.rank_import = ok('log-9');
  await show(MyHikes);
  expect(said().match(/\| Rank \|/g)).toHaveLength(1);
  await tap('Rank Ridge');
  expect(ask.mock.calls[0]![1]).toContain('followers can see');
  await act(async () => { ask.mock.calls[0]![2]![1]!.onPress!(); });
  await settle();
  const sent = calls('rank_import')[0]![1];
  expect(sent.p_import).toBe('i1');
  expect(String(sent.p_at)).toMatch(/^2026-05-0[123]T/);
  expect(useTrailCache.getState().logs.find((l) => l.id === 'log-9')).toMatchObject({ trail_id: 't1', distance_km: 8.05, elevation_gain_m: 200, recorded_path: null, date_unknown: false });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/log', params: { view: 'rankings', rank: 'log-9' } });
});

it('asks a leader, and only a leader, to look again at a route people found harder', async () => {
  const told = { ...outing, took: { people: 8 }, felt: { n: 8, counts: { harder: 5, right: 3 } } };
  answers.club_hike = ok(told);
  await show(Outing);
  expect(said()).not.toContain('Look over the route');
  act(() => tree.unmount());
  client.clear();
  answers.club_hike = ok({ ...told, leads: true });
  await show(Outing);
  expect(said()).toContain('Many found this harder than described');
});

it('says where each hike came from, and only deletes imports', async () => {
  answers.my_history = ok([
    { id: '1', source: 'import', provider: 'garmin', title: 'Ridge', hiked_on: '2026-05-02', distance_m: 8000, gain_m: null },
    { id: '2', source: 'club', provider: 'Lantern Walkers', title: 'Wednesday walk', hiked_on: '2026-12-30', distance_m: 7242, gain_m: 152 },
  ]);
  await show(MyHikes);
  expect(said()).toContain('Imported from Garmin');
  expect(said()).toContain('You said you went, with Lantern Walkers');
  expect(tree.root.findAll((n) => /^Delete /.test(String(n.props.accessibilityLabel)) && typeof n.props.onPress === 'function').every((n) => n.props.accessibilityLabel === 'Delete Ridge')).toBe(true);
});

it('reads a typed distance, a day and a link', () => {
  expect([typedPart('', 8000), typedPart('2', 8000), typedPart('2,5', 8000), typedPart('9', 8000), typedPart('0', 8000), typedPart('1e2', 8000)]).toEqual([null, 3218.69, 4023.36, undefined, undefined, undefined]);
  expect(dayLine('2026-12-26', 2026)).toBe('Sat, Dec 26');
  expect([signupHost('https://Club.example.org/x?y'), signupHost('http://a.b'), signupHost('javascript:alert(1)'), signupHost('https://good.com@evil.com/'), signupHost(null)]).toEqual(['club.example.org', null, null, null, null]);
  expect(sourceLine({ source: 'import', provider: 'zzz' })).toBe('Imported from a file');
});
