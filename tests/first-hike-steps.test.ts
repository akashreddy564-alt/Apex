import AsyncStorage from '@react-native-async-storage/async-storage';

import { countFirstOpen, countStep, sendWaitingSteps } from '@/lib/firstHike';
import { useTrailCache } from '@/stores/trailCache';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) }, isSupabaseConfigured: true }));

const dev = globalThis as unknown as { __DEV__: boolean };
const steps = () => mockRpc.mock.calls.map((call) => (call[1] as { p_step: string }).p_step);

beforeEach(async () => {
  dev.__DEV__ = false;
  await AsyncStorage.clear();
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: true, error: null });
  useTrailCache.setState({ logs: [] });
});
afterAll(() => {
  dev.__DEV__ = true;
});

it('counts each step once, under one random id and nothing else', async () => {
  await countFirstOpen();
  await countFirstOpen();
  await Promise.all([countStep('setup_done'), countStep('log_started'), countStep('setup_done')]);
  expect(steps()).toEqual(['opened', 'setup_done', 'log_started']);
  const args = mockRpc.mock.calls.map((call) => call[1] as Record<string, unknown>);
  expect(new Set(args.map((a) => a.p_install)).size).toBe(1);
  expect(Object.keys(args[0]!).sort()).toEqual(['p_install', 'p_step']);
});

it('never counts an install that was here before', async () => {
  useTrailCache.setState({ logs: [{ id: 'old', trail_id: 't' } as never] });
  await countFirstOpen();
  await countStep('hike_saved');
  expect(mockRpc).not.toHaveBeenCalled();
});

it('keeps a step that could not be sent for the next launch', async () => {
  mockRpc.mockResolvedValue({ data: null, error: { message: 'no such function' } });
  await countFirstOpen();
  await countStep('setup_done');
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: true, error: null });
  await sendWaitingSteps();
  expect(steps()).toEqual(['opened', 'setup_done']);
  await sendWaitingSteps();
  expect(mockRpc).toHaveBeenCalledTimes(2);
});

it('counts nothing while developing', async () => {
  dev.__DEV__ = true;
  await countFirstOpen();
  expect(mockRpc).not.toHaveBeenCalled();
});
