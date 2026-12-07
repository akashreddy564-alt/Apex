import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { launchCheck, shouldCheckOnResume, type UpdatesApi } from './launchUpdate.ts';

function api(over: Partial<UpdatesApi> & { reloads?: number[] } = {}): UpdatesApi & { reloads: number[] } {
  const reloads = over.reloads ?? [];
  return {
    isEnabled: true,
    checkForUpdateAsync: async () => ({ isAvailable: true }),
    fetchUpdateAsync: async () => ({ isNew: true }),
    reloadAsync: async () => {
      reloads.push(1);
    },
    ...over,
    reloads,
  };
}

const notRecording = async () => false;

describe('launch update check', () => {
  it('reloads into a new update', async () => {
    const a = api();
    assert.equal(await launchCheck(a, notRecording), 'reloading');
    assert.equal(a.reloads.length, 1);
  });

  it('does nothing when there is no update', async () => {
    const a = api({ checkForUpdateAsync: async () => ({ isAvailable: false }) });
    assert.equal(await launchCheck(a, notRecording), 'none');
    assert.equal(a.reloads.length, 0);
  });

  it('does not reload when the download was not new', async () => {
    const a = api({ fetchUpdateAsync: async () => ({ isNew: false }) });
    assert.equal(await launchCheck(a, notRecording), 'none');
    assert.equal(a.reloads.length, 0);
  });

  it('keeps the update for later while a hike records', async () => {
    const a = api();
    assert.equal(await launchCheck(a, async () => true), 'kept-for-hike');
    assert.equal(a.reloads.length, 0);
  });

  it('gives up after the time limit and never reloads late', async () => {
    const a = api({ checkForUpdateAsync: () => new Promise((r) => setTimeout(() => r({ isAvailable: true }), 80)) });
    assert.equal(await launchCheck(a, notRecording, 20), 'timeout');
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(a.reloads.length, 0);
  });

  it('survives errors and skips when updates are off', async () => {
    assert.equal(await launchCheck(api({ checkForUpdateAsync: async () => Promise.reject(new Error('offline')) }), notRecording), 'error');
    assert.equal(await launchCheck(api({ isEnabled: false }), notRecording), 'disabled');
  });

  it('checks on resume at most every 30 minutes', () => {
    assert.equal(shouldCheckOnResume(0, 29 * 60_000), false);
    assert.equal(shouldCheckOnResume(0, 30 * 60_000), true);
  });
});
