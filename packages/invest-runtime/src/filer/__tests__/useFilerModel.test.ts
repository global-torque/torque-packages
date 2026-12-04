import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { FilerObjectTree } from '@global-torque/domain-types/filerTypes';
import { useFilerModel } from '../useFilerModel.ts';

const mocks = vi.hoisted(() => ({
  fetchMyObjectTree: vi.fn(),
  fetchObjectTree: vi.fn(),
  uploadFilerFile: vi.fn(),
}));

vi.mock('@global-torque/invest-data/filer', () => ({
  fetchMyObjectTree: mocks.fetchMyObjectTree,
  fetchObjectTree: mocks.fetchObjectTree,
  uploadFilerFile: mocks.uploadFilerFile,
  parseFilerNotificationFields: (value: unknown) => (
    value && typeof value === 'object' && 'data' in value
      ? (value as { data: { fields: Record<string, unknown> } }).data.fields
      : null
  ),
}));

const tree = (id: number): FilerObjectTree => ({
  entities: { [id]: { id, filename: `${id}.pdf` } },
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });
  return { promise, reject, resolve };
}

describe('filer repository', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.fetchMyObjectTree.mockReset();
    mocks.fetchObjectTree.mockReset();
  });

  it('keeps concurrent object results isolated by request key', async () => {
    mocks.fetchObjectTree.mockImplementation(async ({ objectId }: { objectId: number }) => tree(objectId));
    const repository = useFilerModel();
    const [investmentA, investmentB] = await Promise.all([
      repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 101 }),
      repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 202 }),
    ]);

    expect(investmentA).toEqual(tree(101));
    expect(investmentB).toEqual(tree(202));
    expect(repository.getObjectQueryState('private', 'investment', 101).data).toEqual(tree(101));
    expect(repository.getObjectQueryState('private', 'investment', 202).data).toEqual(tree(202));
  });

  it('does not let an older forced response overwrite a newer response', async () => {
    let resolveOld!: (value: FilerObjectTree) => void;
    let resolveNew!: (value: FilerObjectTree) => void;
    mocks.fetchObjectTree
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveNew = resolve; }));
    const repository = useFilerModel();
    const oldRequest = repository.fetchObjectTree({
      access: 'private', objectName: 'investment', objectId: 101, force: true,
    });
    const newRequest = repository.fetchObjectTree({
      access: 'private', objectName: 'investment', objectId: 101, force: true,
    });

    resolveNew(tree(2));
    await newRequest;
    resolveOld(tree(1));
    await oldRequest;
    expect(repository.getObjectQueryState('private', 'investment', 101).data).toEqual(tree(2));
  });

  it('keeps cached filer trees intact when a notification has only identifiers', async () => {
    mocks.fetchObjectTree.mockResolvedValue(tree(1));
    mocks.fetchMyObjectTree.mockResolvedValue(tree(2));
    const repository = useFilerModel();
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 101 });
    await repository.fetchMyObjectTree();
    const initialVersion = repository.objectInvalidationVersion;
    const initialMyTreeVersion = repository.myObjectInvalidationVersion;
    mocks.fetchObjectTree.mockClear();
    mocks.fetchMyObjectTree.mockClear();

    repository.updateNotificationData({
      data: { fields: { object_id: 101, source_file_id: 1, type: 'file_thumbnail' } },
    });

    expect(repository.notificationFieldsState.data).toEqual({
      object_id: 101,
      source_file_id: 1,
      type: 'file_thumbnail',
    });
    expect(repository.getObjectQueryState('private', 'investment', 101).data).toEqual(tree(1));
    expect(repository.myObjectTreeState.data).toEqual(tree(2));
    expect(repository.objectInvalidationVersion).toBe(initialVersion);
    expect(repository.myObjectInvalidationVersion).toBe(initialMyTreeVersion);
    expect(mocks.fetchObjectTree).not.toHaveBeenCalled();
    expect(mocks.fetchMyObjectTree).not.toHaveBeenCalled();
  });

  it('settles deduplicated initial readers with ordered real filer deltas without touching unrelated or public queries', async () => {
    let resolveRequest!: (value: FilerObjectTree) => void;
    mocks.fetchObjectTree.mockImplementationOnce(() => new Promise(resolve => { resolveRequest = resolve; }));
    const repository = useFilerModel();
    const first = repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42 });
    const second = repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42 });
    expect(second).toBeInstanceOf(Promise);
    mocks.fetchObjectTree.mockResolvedValueOnce(tree(201));
    mocks.fetchObjectTree.mockResolvedValueOnce(tree(202));
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 101 });
    await repository.fetchObjectTree({ access: 'public', objectName: 'offer', objectId: 42 });

    const branch = (files: Record<string, unknown>) => ({ entities: { personal: { entities: {
      investment: { entities: { 42: { entities: files } } },
    } } } });
    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 101, branch: branch({ old: { id: 100, filename: 'old.pdf' }, new: { id: 101, filename: 'new.pdf' } }),
    } } });
    repository.updateNotificationData({ data: { fields: { action: 'delete', object_id: 101, deleted_ids: [101] } } });
    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 102, branch: branch({ newer: { id: 102, filename: 'newer.pdf' } }),
    } } });
    resolveRequest({ entities: { old: { id: 100, filename: 'old.pdf' }, sibling: { id: 99, filename: 'sibling.pdf' } } });

    const expected = { entities: {
      old: { id: 100, filename: 'old.pdf' }, sibling: { id: 99, filename: 'sibling.pdf' }, newer: { id: 102, filename: 'newer.pdf' },
    } };
    await expect(first).resolves.toEqual(expected);
    await expect(second).resolves.toEqual(expected);
    expect(repository.getObjectQueryState('private', 'investment', 101).data).toEqual(tree(201));
    expect(repository.getObjectQueryState('public', 'offer', 42).data).toEqual(tree(202));
  });

  it('keeps a loaded refresh patched after a delete and reset ignores its late response', async () => {
    const repository = useFilerModel();
    mocks.fetchObjectTree.mockResolvedValueOnce({ entities: { keep: { id: 1 }, removed: { id: 2 } } });
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42 });
    let resolveRefresh!: (value: FilerObjectTree) => void;
    mocks.fetchObjectTree.mockImplementationOnce(() => new Promise(resolve => { resolveRefresh = resolve; }));
    const refresh = repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42, force: true });
    repository.updateNotificationData({ data: { fields: { action: 'delete', object_id: 2, deleted_ids: [2] } } });
    expect(repository.getObjectQueryState('private', 'investment', 42).data).toEqual({ entities: { keep: { id: 1 } } });
    repository.resetObjectQueries();
    resolveRefresh({ entities: { removed: { id: 2 } } });
    await refresh;
    expect(repository.getObjectQueryState('private', 'investment', 42).data).toBeUndefined();
  });

  it('applies a delete to the settled result of a loaded refresh', async () => {
    const repository = useFilerModel();
    mocks.fetchObjectTree.mockResolvedValueOnce({ entities: { keep: { id: 1 }, removed: { id: 2 } } });
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42 });
    let resolveRefresh!: (value: FilerObjectTree) => void;
    mocks.fetchObjectTree.mockImplementationOnce(() => new Promise(resolve => { resolveRefresh = resolve; }));
    const refresh = repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42, force: true });
    repository.updateNotificationData({ data: { fields: { action: 'delete', object_id: 2, deleted_ids: [2] } } });
    resolveRefresh({ entities: { keep: { id: 1 }, removed: { id: 2 } } });

    await expect(refresh).resolves.toEqual({ entities: { keep: { id: 1 } } });
    expect(repository.getObjectQueryState('private', 'investment', 42).data).toEqual({ entities: { keep: { id: 1 } } });
  });

  it('settles deduplicated account readers with every delta received while their baseline settles', async () => {
    const request = deferred<FilerObjectTree>();
    mocks.fetchMyObjectTree.mockReturnValueOnce(request.promise);
    const repository = useFilerModel();
    const first = repository.fetchMyObjectTree();
    const second = repository.fetchMyObjectTree();

    repository.updateNotificationData({ data: { fields: {
      action: 'upsert',
      object_id: 101,
      branch: { entities: { transient: { id: 101 }, historical: { id: 99 } } },
    } } });
    repository.updateNotificationData({ data: { fields: {
      action: 'delete', object_id: 101, deleted_ids: [101],
    } } });
    request.resolve({ entities: { sibling: { id: 1 } } });
    await Promise.resolve();
    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 102, branch: { entities: { latest: { id: 102 } } },
    } } });

    const expected = { entities: { historical: { id: 99 }, latest: { id: 102 }, sibling: { id: 1 } } };
    await expect(first).resolves.toEqual(expected);
    await expect(second).resolves.toEqual(expected);
    expect(repository.myObjectTreeState.data).toEqual(expected);
  });

  it('settles account and private readers with a delta appended after their final tail check', async () => {
    const privateRequest = deferred<FilerObjectTree>();
    const accountRequest = deferred<FilerObjectTree>();
    mocks.fetchObjectTree.mockReturnValueOnce(privateRequest.promise);
    mocks.fetchMyObjectTree.mockReturnValueOnce(accountRequest.promise);
    const repository = useFilerModel();
    const privateFirst = repository.fetchObjectTree({
      access: 'private', objectName: 'investment', objectId: 42,
    });
    const privateSecond = repository.fetchObjectTree({
      access: 'private', objectName: 'investment', objectId: 42,
    });
    const accountFirst = repository.fetchMyObjectTree();
    const accountSecond = repository.fetchMyObjectTree();
    const branch = { entities: { personal: { entities: {
      investment: { entities: { 42: { entities: { latest: { id: 102 } } } } },
    } } } };

    privateRequest.resolve({ entities: { privateSibling: { id: 1 } } });
    accountRequest.resolve({ entities: { accountSibling: { id: 2 } } });
    await Promise.resolve();
    const publishDelta = new Promise<void>((resolve) => {
      queueMicrotask(() => {
        repository.updateNotificationData({ data: { fields: {
          action: 'upsert', object_id: 102, branch,
        } } });
        resolve();
      });
    });
    await Promise.resolve();
    await publishDelta;

    const expectedPrivate = { entities: { privateSibling: { id: 1 }, latest: { id: 102 } } };
    const expectedAccount = {
      entities: {
        accountSibling: { id: 2 },
        personal: { entities: { investment: { entities: { 42: { entities: { latest: { id: 102 } } } } } } },
      },
    };
    await expect(privateFirst).resolves.toEqual(expectedPrivate);
    await expect(privateSecond).resolves.toEqual(expectedPrivate);
    await expect(accountFirst).resolves.toEqual(expectedAccount);
    await expect(accountSecond).resolves.toEqual(expectedAccount);
    expect(repository.getObjectQueryState('private', 'investment', 42).data).toEqual(expectedPrivate);
    expect(repository.myObjectTreeState.data).toEqual(expectedAccount);
  });

  it('prunes moved files from loaded and pending private queries without touching public caches', async () => {
    const pendingRequest = deferred<FilerObjectTree>();
    mocks.fetchObjectTree
      .mockResolvedValueOnce({ entities: { removed: { id: 101 }, sibling: { id: 1 } } })
      .mockResolvedValueOnce({ entities: { publicFile: { id: 101 }, publicSibling: { id: 2 } } })
      .mockReturnValueOnce(pendingRequest.promise);
    const repository = useFilerModel();
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42 });
    await repository.fetchObjectTree({ access: 'public', objectName: 'offer', objectId: 42 });
    const pending = repository.fetchObjectTree({
      access: 'private', objectName: 'investment', objectId: 77,
    });
    const branch = { entities: { personal: { entities: {
      investment: { entities: { 43: { entities: { moved: { id: 101 } } } } },
    } } } };

    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 101, deleted_ids: [101], branch,
    } } });
    pendingRequest.resolve({ entities: { removed: { id: 101 }, sibling: { id: 3 } } });

    await expect(pending).resolves.toEqual({ entities: { sibling: { id: 3 } } });
    expect(repository.getObjectQueryState('private', 'investment', 42).data).toEqual({
      entities: { sibling: { id: 1 } },
    });
    expect(repository.getObjectQueryState('public', 'offer', 42).data).toEqual({
      entities: { publicFile: { id: 101 }, publicSibling: { id: 2 } },
    });
  });

  it('preserves a loaded private tree patched by WebSocket when its refresh fails', async () => {
    const repository = useFilerModel();
    mocks.fetchObjectTree.mockResolvedValueOnce({ entities: { keep: { id: 1 }, removed: { id: 2 } } });
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 42 });
    const refresh = deferred<FilerObjectTree>();
    mocks.fetchObjectTree.mockReturnValueOnce(refresh.promise);
    const pending = repository.fetchObjectTree({
      access: 'private', objectName: 'investment', objectId: 42, force: true,
    });
    repository.updateNotificationData({ data: { fields: {
      action: 'delete', object_id: 2, deleted_ids: [2],
    } } });
    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 3, branch: { entities: { personal: { entities: {
        investment: { entities: { 42: { entities: { added: { id: 3 } } } } },
      } } } },
    } } });
    refresh.reject(new Error('refresh failed'));

    await expect(pending).rejects.toThrow('refresh failed');
    expect(repository.getObjectQueryState('private', 'investment', 42).data).toEqual({
      entities: { keep: { id: 1 }, added: { id: 3 } },
    });
    expect(mocks.fetchObjectTree).toHaveBeenCalledTimes(2);
  });

  it('projects generic private query paths and rejects malformed branch deltas without changing loaded trees', async () => {
    const repository = useFilerModel();
    mocks.fetchObjectTree.mockResolvedValueOnce({ entities: { sibling: { id: 1 } } });
    await repository.fetchObjectTree({
      access: 'private', objectName: 'portfolio/investment', objectId: '42/documents',
    });
    const validBranch = {
      entities: {
        personal: {
          entities: {
            portfolio: {
              entities: {
                investment: {
                  entities: {
                    42: { entities: { documents: { entities: { added: { id: 2 } } } } },
                  },
                },
              },
            },
          },
        },
      },
    };
    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 2, branch: validBranch,
    } } });
    const state = repository.getObjectQueryState('private', 'portfolio/investment', '42/documents');
    expect(state.data).toEqual({ entities: { sibling: { id: 1 }, added: { id: 2 } } });

    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 3, branch: validBranch, deleted_ids: [0],
    } } });
    expect(state.data).toEqual({ entities: { sibling: { id: 1 }, added: { id: 2 } } });
    repository.updateNotificationData({ data: { fields: {
      action: 'upsert', object_id: 3, branch: { entities: null },
    } } });
    expect(state.data).toEqual({ entities: { sibling: { id: 1 }, added: { id: 2 } } });
    expect(mocks.fetchObjectTree).toHaveBeenCalledOnce();
  });

  it('invalidates cached object trees only through the explicit invalidation action', async () => {
    mocks.fetchObjectTree.mockResolvedValue(tree(1));
    const repository = useFilerModel();
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 101 });
    const initialVersion = repository.objectInvalidationVersion;

    repository.invalidateObjectTree('private', 'investment', 101);

    expect(repository.getObjectQueryState('private', 'investment', 101).data).toBeUndefined();
    expect(repository.objectInvalidationVersion).toBe(initialVersion + 1);
  });

  it('caches an empty authenticated account tree and refreshes it only when forced', async () => {
    mocks.fetchMyObjectTree.mockResolvedValue({ entities: {} });
    const repository = useFilerModel();

    await repository.fetchMyObjectTree();
    await repository.fetchMyObjectTree();
    await repository.fetchMyObjectTree({ force: true });

    expect(mocks.fetchMyObjectTree).toHaveBeenCalledTimes(2);
    expect(repository.myObjectTreeState.data).toEqual({ entities: {} });
    expect(repository.isMyObjectTreeCacheValid).toBe(true);
  });

  it('retains account data through a failed refresh', async () => {
    const repository = useFilerModel();
    mocks.fetchMyObjectTree.mockResolvedValueOnce(tree(1));
    await repository.fetchMyObjectTree();

    mocks.fetchMyObjectTree.mockRejectedValueOnce(new Error('refresh failed'));
    await expect(repository.fetchMyObjectTree({ force: true })).rejects.toThrow('refresh failed');
    expect(repository.myObjectTreeState.data).toEqual(tree(1));
    expect(repository.isMyObjectTreeCacheValid).toBe(false);
    expect(repository.myObjectTreeState.error?.message).toBe('refresh failed');
  });

  it('resets profile-keyed trees without clearing the authenticated account cache', async () => {
    mocks.fetchObjectTree.mockResolvedValue(tree(101));
    mocks.fetchMyObjectTree.mockResolvedValue(tree(1));
    const repository = useFilerModel();
    await repository.fetchObjectTree({ access: 'private', objectName: 'investment', objectId: 101 });
    await repository.fetchMyObjectTree();

    repository.resetObjectQueries();

    expect(repository.getObjectQueryState('private', 'investment', 101).data).toBeUndefined();
    expect(repository.myObjectTreeState.data).toEqual(tree(1));
    expect(repository.isMyObjectTreeCacheValid).toBe(true);
  });

  it('does not let reset or stale account responses write state', async () => {
    let resolveOld!: (value: FilerObjectTree) => void;
    mocks.fetchMyObjectTree.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
    const repository = useFilerModel();
    const request = repository.fetchMyObjectTree({ force: true });

    resolveOld(tree(1));
    await Promise.resolve();
    repository.resetAll();
    await request;

    expect(repository.myObjectTreeState.data).toBeUndefined();
    expect(repository.isMyObjectTreeCacheValid).toBe(false);
  });

  it('does not publish an older account baseline after a forced replacement starts', async () => {
    const oldRequest = deferred<FilerObjectTree>();
    const newRequest = deferred<FilerObjectTree>();
    mocks.fetchMyObjectTree
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);
    const repository = useFilerModel();
    const old = repository.fetchMyObjectTree({ force: true });

    oldRequest.resolve(tree(1));
    await Promise.resolve();
    const replacement = repository.fetchMyObjectTree({ force: true });
    await old;
    expect(repository.myObjectTreeState.data).toBeUndefined();

    newRequest.resolve(tree(2));
    await expect(replacement).resolves.toEqual(tree(2));
    expect(repository.myObjectTreeState.data).toEqual(tree(2));
  });

  it('does not publish an account response that resolves after its signal aborts', async () => {
    const request = deferred<FilerObjectTree>();
    mocks.fetchMyObjectTree.mockReturnValueOnce(request.promise);
    const repository = useFilerModel();
    const controller = new AbortController();
    const pending = repository.fetchMyObjectTree({ signal: controller.signal });

    controller.abort();
    request.resolve(tree(1));
    await expect(pending).resolves.toEqual(tree(1));
    expect(repository.myObjectTreeState.data).toBeUndefined();
    expect(repository.isMyObjectTreeCacheValid).toBe(false);
  });

  it('rejects aborted account requests without creating a visible repository error', async () => {
    const abortError = new DOMException('The request was aborted.', 'AbortError');
    mocks.fetchMyObjectTree.mockRejectedValueOnce(abortError);
    const repository = useFilerModel();

    await expect(repository.fetchMyObjectTree({ signal: new AbortController().signal })).rejects.toBe(abortError);

    expect(repository.myObjectTreeState.error).toBeNull();
  });

});
