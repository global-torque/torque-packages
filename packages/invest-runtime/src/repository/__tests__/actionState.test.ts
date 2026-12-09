import { describe, expect, it } from 'vitest';
import { DEFAULT_OFFLINE_RESPONSE_SOURCE_HEADER } from '@global-torque/invest-data/service/apiClientHooks';
import {
  createActionState,
  createRepositoryStates,
  withActionState,
} from '../actionState';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
};

describe('withActionState', () => {
  it('keeps the newest result when an older request settles later', async () => {
    const state = createActionState<string | undefined>();
    const older = deferred<string>();
    const newer = deferred<string>();

    const olderCall = withActionState(state, () => older.promise);
    const newerCall = withActionState(state, () => newer.promise);

    newer.resolve('newer');
    await expect(newerCall).resolves.toBe('newer');
    older.resolve('older');
    // Every caller still receives its own result.
    await expect(olderCall).resolves.toBe('older');
    expect(state.value).toMatchObject({ data: 'newer', loading: false, error: null });

    const olderFailure = deferred<string>();
    const olderFailedCall = withActionState(state, () => olderFailure.promise);
    const latest = withActionState(state, async () => 'latest');
    await latest;
    olderFailure.reject(new Error('older failure'));
    await expect(olderFailedCall).rejects.toThrow('older failure');
    expect(state.value.data).toBe('latest');
    expect(state.value.error).toBeNull();
  });

  it('does not write a request that was in flight during resetAll', async () => {
    const { getItemState, resetAll } = createRepositoryStates<{ getItemState: string }>({
      getItemState: undefined,
    });
    const pending = deferred<string>();
    const call = withActionState(getItemState, () => pending.promise);

    resetAll();
    pending.resolve('stale');
    await expect(call).resolves.toBe('stale');

    expect(getItemState.value.data).toBeUndefined();
    expect(getItemState.value.loading).toBe(false);
  });

  it('applies response metadata only for the newest request', async () => {
    const state = createActionState<string | undefined>();
    const older = deferred<string>();
    const olderCall = withActionState(state, () => older.promise, {
      responseHeaders: () => new Headers({ [DEFAULT_OFFLINE_RESPONSE_SOURCE_HEADER]: 'offline-cache' }),
    });
    await withActionState(state, async () => 'newer', {
      responseHeaders: () => new Headers({ [DEFAULT_OFFLINE_RESPONSE_SOURCE_HEADER]: 'network' }),
    });
    expect(state.value).toMatchObject({ data: 'newer', dataSource: 'network' });

    older.resolve('older');
    await olderCall;
    expect(state.value).toMatchObject({ data: 'newer', dataSource: 'network' });
  });
});
