import { acceptHMRUpdate, defineStore } from 'pinia';
import { ref } from 'vue';
import type {
  FilerAccess,
  FilerId,
  IFilerItem,
  FilerNotificationFields,
  FilerObjectTree,
  FilerUploadResult,
} from '@global-torque/domain-types/filerTypes';
import {
  fetchMyObjectTree as requestMyObjectTree,
  fetchObjectTree as requestObjectTree,
  parseFilerNotificationFields,
  uploadFilerFile,
} from '@global-torque/invest-data/filer';
import type { ActionState } from '@global-torque/invest-data/repository';

export type FilerObjectQueryState = ActionState<FilerObjectTree>;
type TreeTransform = (tree: FilerObjectTree) => FilerObjectTree;
type PendingQuery = {
  version: number;
  canonical: Promise<FilerObjectTree>;
  tail: Promise<TreeTransform>;
};

const createQueryState = (): FilerObjectQueryState => ({
  data: undefined,
  loading: false,
  error: null,
});

const createQueryKey = (access: FilerAccess, objectName: string, objectId: FilerId) => (
  `${access}:${objectName}:${String(objectId)}`
);

const isAbortError = (error: unknown, signal?: AbortSignal): boolean => (
  signal?.aborted === true
  || (error instanceof DOMException && error.name === 'AbortError')
  || (error instanceof Error && error.name === 'AbortError')
);

const asRecord = (value: unknown): Record<string, unknown> | null => (
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
);

const removeIds = (tree: FilerObjectTree, deletedIds: Set<string>): FilerObjectTree => {
  const visit = (item: Record<string, unknown>): Record<string, unknown> | null => {
    if (item.id !== undefined && deletedIds.has(String(item.id))) return null;
    const entities = asRecord(item.entities);
    if (!entities) return item;
    const nextEntities: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(entities)) {
      const childRecord = asRecord(child);
      const nextChild = childRecord ? visit(childRecord) : child;
      if (nextChild !== null) nextEntities[key] = nextChild;
    }
    return { ...item, entities: nextEntities };
  };
  const result = visit({ entities: tree.entities });
  return { entities: (result?.entities ?? {}) as Record<string, IFilerItem> };
};

const mergeBranch = (tree: FilerObjectTree, branch: unknown): FilerObjectTree => {
  const mergeItem = (current: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown> => {
    const currentEntities = asRecord(current.entities);
    const incomingEntities = asRecord(incoming.entities);
    if (!currentEntities || !incomingEntities) return { ...current, ...incoming };
    const entities = { ...currentEntities };
    for (const [key, child] of Object.entries(incomingEntities)) {
      const currentChild = asRecord(entities[key]);
      const incomingChild = asRecord(child);
      entities[key] = currentChild && incomingChild
        ? mergeItem(currentChild, incomingChild)
        : child;
    }
    return { ...current, ...incoming, entities };
  };
  const incoming = asRecord(branch);
  if (!incoming) return tree;
  const result = mergeItem({ entities: tree.entities }, incoming);
  return { entities: (result.entities ?? {}) as Record<string, IFilerItem> };
};

const isValidFilerNode = (value: unknown): value is Record<string, unknown> => {
  const node = asRecord(value);
  if (!node) return false;
  if (!Object.hasOwn(node, 'entities')) return true;
  const entities = asRecord(node.entities);
  if (!entities) return false;
  return Object.values(entities).every(isValidFilerNode);
};

const isValidFilerBranch = (value: unknown): value is Record<string, unknown> => {
  const branch = asRecord(value);
  if (!branch || !Object.hasOwn(branch, 'entities')) return false;
  return isValidFilerNode(branch);
};

const filerDelta = (fields: FilerNotificationFields): TreeTransform | null => {
  const action = fields.action;
  const branch = fields.branch;
  const hasDeletedIds = Object.hasOwn(fields, 'deleted_ids');
  const deletedIds = fields.deleted_ids;
  if (hasDeletedIds && !Array.isArray(deletedIds)) return null;
  if (Array.isArray(deletedIds) && !deletedIds.every(id => (
    typeof id === 'number' && Number.isSafeInteger(id) && id > 0
  ))) return null;
  const deleted = new Set<string>(Array.isArray(deletedIds) ? deletedIds.map(String) : []);
  if (action !== 'upsert' && action !== 'delete') return null;
  if (action === 'upsert' && !isValidFilerBranch(fields.branch)) return null;
  if (action === 'delete' && !deleted.size) return null;
  return (tree) => {
    const pruned = deleted.size ? removeIds(tree, deleted) : tree;
    return action === 'delete' ? pruned : mergeBranch(pruned, branch);
  };
};

const privateBranchForQuery = (
  branch: unknown,
  objectName: string,
  objectId: string,
): FilerObjectTree | null => {
  const entities = asRecord(asRecord(branch)?.entities);
  const personal = asRecord(entities?.personal);
  const segments = [...objectName.split('/'), ...objectId.split('/')].filter(Boolean);
  if (
    !personal
    || !segments.length
    || segments[0] === 'offer'
    || segments.some(segment => segment === '.' || segment === '..')
  ) return null;
  let target = personal;
  for (const segment of segments) {
    target = asRecord(asRecord(target.entities)?.[segment]) ?? {};
    if (!Object.keys(target).length) return null;
  }
  const targetEntities = asRecord(target.entities);
  return targetEntities ? { entities: targetEntities as Record<string, IFilerItem> } : null;
};

export const useFilerModel = defineStore('filer-model', () => {
  const objectQueries = ref<Record<string, FilerObjectQueryState>>({});
  const pendingQueries = new Map<string, PendingQuery>();
  const queryVersions = new Map<string, number>();
  const objectInvalidationVersion = ref(0);
  const myObjectTreeState = ref<FilerObjectQueryState>(createQueryState());
  const isMyObjectTreeCacheValid = ref(false);
  const myObjectInvalidationVersion = ref(0);
  let pendingMyObjectTree: PendingQuery | null = null;
  let myObjectTreeGeneration = 0;
  const notificationFieldsState = ref<ActionState<FilerNotificationFields>>({
    data: undefined,
    loading: false,
    error: null,
  });
  const getObjectQueryState = (
    access: FilerAccess,
    objectName: string,
    objectId: FilerId,
  ): FilerObjectQueryState => {
    const key = createQueryKey(access, objectName, objectId);
    if (!objectQueries.value[key]) objectQueries.value[key] = createQueryState();
    return objectQueries.value[key];
  };

  const fetchObjectTree = (options: {
    access: FilerAccess;
    objectId: FilerId;
    objectName: string;
    signal?: AbortSignal;
    force?: boolean;
  }): Promise<FilerObjectTree> => {
    const key = createQueryKey(options.access, options.objectName, options.objectId);
    const state = getObjectQueryState(options.access, options.objectName, options.objectId);
    if (!options.force && state.data) return Promise.resolve(state.data);
    const pending = pendingQueries.get(key);
    if (!options.force && !options.signal && pending) return pending.canonical;
    const requestVersion = (queryVersions.get(key) ?? 0) + 1;
    queryVersions.set(key, requestVersion);
    state.loading = true;
    state.error = null;
    let pendingQuery!: PendingQuery;
    const request = (async () => {
      try {
        const tree = await requestObjectTree(options);
        let settled!: FilerObjectTree;
        while (true) {
          const tail = pendingQuery.tail;
          const transform = await tail;
          await Promise.resolve();
          if (tail !== pendingQuery.tail) continue;
          settled = transform(tree);
          break;
        }
        if (
          queryVersions.get(key) === requestVersion
          && objectQueries.value[key] === state
          && !options.signal?.aborted
        ) state.data = settled;
        return settled;
      } catch (error) {
        if (queryVersions.get(key) === requestVersion && objectQueries.value[key] === state) {
          state.error = error instanceof Error ? error : new Error(String(error));
        }
        throw error;
      } finally {
        if (queryVersions.get(key) === requestVersion && objectQueries.value[key] === state) {
          state.loading = false;
          if (pendingQueries.get(key) === pendingQuery) pendingQueries.delete(key);
        }
      }
    })();
    pendingQuery = { version: requestVersion, canonical: request, tail: Promise.resolve(tree => tree) };
    pendingQueries.set(key, pendingQuery);
    return request;
  };

  const fetchMyObjectTree = (options: { signal?: AbortSignal; force?: boolean } = {}): Promise<FilerObjectTree> => {
    const state = myObjectTreeState.value;
    if (!options.force && isMyObjectTreeCacheValid.value && state.data !== undefined) {
      return Promise.resolve(state.data);
    }
    if (!options.force && !options.signal && pendingMyObjectTree) return pendingMyObjectTree.canonical;

    const requestGeneration = ++myObjectTreeGeneration;
    isMyObjectTreeCacheValid.value = false;
    state.loading = true;
    state.error = null;
    let pendingQuery!: PendingQuery;
    const request = (async () => {
      try {
        const tree = await requestMyObjectTree({ signal: options.signal });
        let settled!: FilerObjectTree;
        while (true) {
          const tail = pendingQuery.tail;
          const transform = await tail;
          await Promise.resolve();
          if (tail !== pendingQuery.tail) continue;
          settled = transform(tree);
          break;
        }
        if (
          myObjectTreeGeneration === requestGeneration
          && myObjectTreeState.value === state
          && !options.signal?.aborted
        ) {
          state.data = settled;
          state.error = null;
          isMyObjectTreeCacheValid.value = true;
        }
        return settled;
      }
      catch (error) {
        if (
          myObjectTreeGeneration === requestGeneration
          && myObjectTreeState.value === state
          && !isAbortError(error, options.signal)
        ) {
          state.error = error instanceof Error ? error : new Error(String(error));
        }
        throw error;
      }
      finally {
        if (myObjectTreeGeneration === requestGeneration && myObjectTreeState.value === state) {
          state.loading = false;
          if (pendingMyObjectTree === pendingQuery) pendingMyObjectTree = null;
        }
      }
    })();
    pendingQuery = { version: requestGeneration, canonical: request, tail: Promise.resolve(tree => tree) };
    pendingMyObjectTree = pendingQuery;
    return request;
  };

  const uploadFile = (
    file: File,
    options: {
      objectId: FilerId;
      objectName: string;
      userId: number;
      signal?: AbortSignal;
    },
  ): Promise<FilerUploadResult> => uploadFilerFile(file, options);

  const invalidateObjectTree = (access: FilerAccess, objectName: string, objectId: FilerId) => {
    const key = createQueryKey(access, objectName, objectId);
    queryVersions.set(key, (queryVersions.get(key) ?? 0) + 1);
    pendingQueries.delete(key);
    delete objectQueries.value[key];
    objectInvalidationVersion.value += 1;
  };

  const resetObjectQueries = () => {
    const keys = new Set([
      ...queryVersions.keys(),
      ...pendingQueries.keys(),
      ...Object.keys(objectQueries.value),
    ]);
    for (const key of keys) queryVersions.set(key, (queryVersions.get(key) ?? 0) + 1);
    pendingQueries.clear();
    objectQueries.value = {};
    objectInvalidationVersion.value += 1;
  };

  const invalidateMyObjectTree = () => {
    myObjectTreeGeneration += 1;
    pendingMyObjectTree = null;
    myObjectTreeState.value.loading = false;
    isMyObjectTreeCacheValid.value = false;
    myObjectInvalidationVersion.value += 1;
  };

  const updateNotificationData = (notification: unknown) => {
    const fields = parseFilerNotificationFields(notification);
    if (!fields) return;
    notificationFieldsState.value = {
      data: fields,
      loading: false,
      error: null,
    };
    if (typeof fields.object_id !== 'number' || !Number.isSafeInteger(fields.object_id) || fields.object_id <= 0) return;
    const delta = filerDelta(fields);
    if (!delta) return;
    const deletionDelta = fields.action === 'upsert'
      && Array.isArray(fields.deleted_ids)
      && fields.deleted_ids.length > 0
      ? filerDelta({ ...fields, action: 'delete' })
      : null;

    for (const [key, state] of Object.entries(objectQueries.value)) {
      const [access, objectName, ...idParts] = key.split(':');
      if (access !== 'private') continue;
      const queryId = idParts.join(':');
      const branch = fields.action === 'upsert'
        ? privateBranchForQuery(fields.branch, objectName, queryId)
        : {};
      const queryDelta = fields.action === 'upsert'
        ? branch
          ? filerDelta({ ...fields, branch })
          : deletionDelta
        : delta;
      if (!queryDelta) continue;
      if (state.data) state.data = queryDelta(state.data);
      const pending = pendingQueries.get(key);
      if (pending && pending.version === queryVersions.get(key)) {
        pending.tail = pending.tail.then(previous => tree => queryDelta(previous(tree)));
        void pending.tail.catch(() => undefined);
      }
    }
    if (myObjectTreeState.value.data) {
      myObjectTreeState.value.data = delta(myObjectTreeState.value.data);
    }
    if (pendingMyObjectTree && pendingMyObjectTree.version === myObjectTreeGeneration) {
      pendingMyObjectTree.tail = pendingMyObjectTree.tail.then(previous => tree => delta(previous(tree)));
      void pendingMyObjectTree.tail.catch(() => undefined);
    }
  };

  const resetAll = () => {
    resetObjectQueries();
    myObjectTreeGeneration += 1;
    pendingMyObjectTree = null;
    myObjectTreeState.value = createQueryState();
    isMyObjectTreeCacheValid.value = false;
    myObjectInvalidationVersion.value += 1;
    notificationFieldsState.value = {
      data: undefined,
      loading: false,
      error: null,
    };
  };

  return {
    objectQueries,
    objectInvalidationVersion,
    myObjectTreeState,
    isMyObjectTreeCacheValid,
    myObjectInvalidationVersion,
    fetchMyObjectTree,
    notificationFieldsState,
    fetchObjectTree,
    getObjectQueryState,
    invalidateObjectTree,
    resetObjectQueries,
    resetAll,
    updateNotificationData,
    uploadFile,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useFilerModel, import.meta.hot));
}
