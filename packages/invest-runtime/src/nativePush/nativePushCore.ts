import type { INotification } from '@global-torque/domain-types/notificationsTypes';
import { isEmptyNotificationId, readNotificationObjectId, toNotificationId } from '@global-torque/invest-core/notifications/ids';

export const NATIVE_PUSH_EXPLAINER_STATE_KEY = 'invest-pro:native-push:explainer-decision';
export const NATIVE_PUSH_PERMISSION_STATE_KEY = 'invest-pro:native-push:permission-decision';
export const NATIVE_PUSH_TOKEN_SYNC_STATE_KEY = 'invest-pro:native-push:token-sync-v1';
export const NATIVE_PUSH_CURRENT_TOKEN_STATE_KEY = 'invest-pro:native-push:current-token-v1';
export const NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY = 'invest-pro:native-push:token-refresh-v1';
export const NATIVE_PUSH_NOTIFICATIONS_FALLBACK_PATH = '/dashboard/notifications';
export const NATIVE_PUSH_DEFAULT_CHANNEL_ID = 'invest-pro-default';
export const NATIVE_PUSH_PROVIDER = 'fcm';

export type NativePushPlatform = 'android' | 'ios';
export type NativePushExplainerDecision = 'accepted' | 'rejected' | 'deferred';
export type NativePushPermissionDecision = 'granted' | 'denied';
export type NativePushFlowAction = 'noop' | 'show-explainer' | 'request-permission' | 'register';

export type NativePushPayloadParseResult =
  | { ok: true; notification: INotification }
  | {
    ok: false;
    reason: string;
    /** A record whose own ID or object ID is not valid. A tap can still route it, the inbox must not store it. */
    unverifiedRecord?: unknown;
  };

export interface NativePushRuntimeInfo {
  isNativePlatform: boolean;
  platform: string;
  isPushPluginAvailable?: boolean;
  isMessagingPluginAvailable?: boolean;
}

export interface NativePushFlowState {
  isEligible: boolean;
  isAuthenticated: boolean;
  explainerDecision?: NativePushExplainerDecision | null;
  permissionDecision?: NativePushPermissionDecision | null;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

type NativePushTokenSyncState = {
  syncedAtByKey: Record<string, string>;
};

type NativePushTokenState = {
  userId: string;
  platform: NativePushPlatform;
  token: string;
  updatedAt: string;
  source: 'current' | 'refresh';
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Decodes JSON text, also when it was encoded more than once. */
function parseObjectCandidate(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  try {
    return parseObjectCandidate(JSON.parse(value));
  } catch {
    return value;
  }
}

function toFiniteNumber(value: unknown): number | null {
  if ((typeof value === 'string' && !value.trim()) || (typeof value === 'object' && value !== null)) {
    return null;
  }

  const numericValue = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function toNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function normalizeNotificationData(value: unknown): Record<string, unknown> | null {
  const parsedData = parseObjectCandidate(value);

  if (!isRecord(parsedData)) {
    return null;
  }

  const fields = parseObjectCandidate(parsedData.fields);

  if (!isRecord(fields)) {
    return null;
  }

  return {
    ...parsedData,
    fields,
  };
}

function normalizeNotificationCandidate(candidate: unknown): NativePushPayloadParseResult | null {
  const parsedCandidate = parseObjectCandidate(candidate);

  if (!isRecord(parsedCandidate)) {
    return null;
  }

  const notificationData = normalizeNotificationData(parsedCandidate.data)
    ?? normalizeNotificationData(parsedCandidate);

  if (!notificationData) {
    return null;
  }

  const userId = toFiniteNumber(parsedCandidate.user_id);
  const content = toNonEmptyString(parsedCandidate.content);
  const status = toNonEmptyString(parsedCandidate.status);
  const type = toNonEmptyString(parsedCandidate.type);
  const createdAt = toNonEmptyString(parsedCandidate.created_at);
  const updatedAt = toNonEmptyString(parsedCandidate.updated_at);
  const objectName = toNonEmptyString(notificationData.obj);

  if (
    parsedCandidate.id === undefined
    || userId === null
    || !content
    || !status
    || !type
    || !createdAt
    || !updatedAt
    || !objectName
    || notificationData.object_id === undefined
    || notificationData.object_id === null
  ) {
    return null;
  }

  const fields = notificationData.fields as Record<string, unknown>;
  const record = {
    user_id: userId,
    content,
    status,
    type,
    created_at: createdAt,
    updated_at: updatedAt,
  };
  const recordFields = { ...fields, type: toNonEmptyString(fields.type) ?? type };
  const id = toNotificationId(parsedCandidate.id);

  if (id === undefined || readNotificationObjectId(notificationData.object_id, fields.object_id) === null) {
    return {
      ok: false,
      reason: 'Native push payload has a malformed or conflicting ID.',
      unverifiedRecord: {
        ...record,
        id: parsedCandidate.id,
        data: { obj: objectName, object_id: notificationData.object_id, fields: recordFields },
      },
    };
  }

  return {
    ok: true,
    notification: {
      ...record,
      id,
      data: {
        obj: objectName,
        object_id: toNotificationId(notificationData.object_id) ?? 0,
        fields: recordFields,
      },
    },
  };
}

function collectPayloadCandidates(payload: unknown): unknown[] {
  const parsedPayload = parseObjectCandidate(payload);

  if (!isRecord(parsedPayload)) {
    return [parsedPayload];
  }

  const data = parseObjectCandidate(parsedPayload.data);
  const notification = parseObjectCandidate(parsedPayload.notification);
  const payloadValue = parseObjectCandidate(parsedPayload.payload);
  const raw = parseObjectCandidate(parsedPayload.raw);

  const candidates = [
    parsedPayload,
    data,
    notification,
    payloadValue,
    raw,
  ];

  if (isRecord(data)) {
    candidates.push(
      parseObjectCandidate(data.notification),
      parseObjectCandidate(data.notificationPayload),
      parseObjectCandidate(data.payload),
      parseObjectCandidate(data.raw),
      parseObjectCandidate(data.notification_payload),
      parseObjectCandidate(data.notification_payload_json),
      parseObjectCandidate(data.native_push_notification),
    );
  }

  return candidates;
}

function readTokenSyncState(storage: StorageLike): NativePushTokenSyncState {
  try {
    const rawState = storage.getItem(NATIVE_PUSH_TOKEN_SYNC_STATE_KEY);
    const parsedState = rawState ? JSON.parse(rawState) : null;

    if (isRecord(parsedState) && isRecord(parsedState.syncedAtByKey)) {
      return {
        syncedAtByKey: Object.fromEntries(
          Object.entries(parsedState.syncedAtByKey)
            .filter(([, value]) => typeof value === 'string'),
        ) as Record<string, string>,
      };
    }
  } catch {
    return { syncedAtByKey: {} };
  }

  return { syncedAtByKey: {} };
}

function writeTokenSyncState(storage: StorageLike, state: NativePushTokenSyncState) {
  storage.setItem(NATIVE_PUSH_TOKEN_SYNC_STATE_KEY, JSON.stringify(state));
}

export function isAndroidCapacitorRuntime(runtime: NativePushRuntimeInfo): boolean {
  return (
    runtime.isNativePlatform
    && runtime.platform === 'android'
    && (runtime.isMessagingPluginAvailable ?? runtime.isPushPluginAvailable) !== false
  );
}

export function getNativePushPlatform(runtime: NativePushRuntimeInfo): NativePushPlatform | null {
  if (
    !runtime.isNativePlatform
    || (runtime.isMessagingPluginAvailable ?? runtime.isPushPluginAvailable) === false
  ) {
    return null;
  }

  return runtime.platform === 'android' || runtime.platform === 'ios'
    ? runtime.platform
    : null;
}

export function isNativePushCapacitorRuntime(runtime: NativePushRuntimeInfo): boolean {
  return getNativePushPlatform(runtime) !== null;
}

export function resolveNativePushFlowAction(state: NativePushFlowState): NativePushFlowAction {
  if (!state.isEligible || !state.isAuthenticated) {
    return 'noop';
  }

  if (!state.explainerDecision) {
    return 'show-explainer';
  }

  if (state.explainerDecision === 'rejected' || state.permissionDecision === 'denied') {
    return 'noop';
  }

  if (state.explainerDecision === 'deferred') {
    return 'show-explainer';
  }

  if (state.permissionDecision === 'granted') {
    return 'register';
  }

  return 'request-permission';
}

export function readExplainerDecision(storage: StorageLike): NativePushExplainerDecision | null {
  const value = storage.getItem(NATIVE_PUSH_EXPLAINER_STATE_KEY);
  return value === 'accepted' || value === 'rejected' || value === 'deferred' ? value : null;
}

export function persistExplainerDecision(storage: StorageLike, decision: NativePushExplainerDecision) {
  storage.setItem(NATIVE_PUSH_EXPLAINER_STATE_KEY, decision);
}

export function readPermissionDecision(storage: StorageLike): NativePushPermissionDecision | null {
  const value = storage.getItem(NATIVE_PUSH_PERMISSION_STATE_KEY);
  return value === 'granted' || value === 'denied' ? value : null;
}

export function persistPermissionDecision(storage: StorageLike, decision: NativePushPermissionDecision) {
  storage.setItem(NATIVE_PUSH_PERMISSION_STATE_KEY, decision);
}

export function createNativePushTokenSyncKey(
  userId: string,
  platform: NativePushPlatform,
  token: string,
): string {
  return `${encodeURIComponent(userId)}:${platform}:${encodeURIComponent(token)}`;
}

export function hasSyncedNativePushToken(
  storage: StorageLike,
  userId: string,
  platform: NativePushPlatform,
  token: string,
): boolean {
  const state = readTokenSyncState(storage);
  return Boolean(state.syncedAtByKey[createNativePushTokenSyncKey(userId, platform, token)]);
}

export function shouldSubscribeNativePushToken(
  storage: StorageLike,
  userId: string,
  platform: NativePushPlatform,
  token: string,
): boolean {
  return Boolean(userId && token && !hasSyncedNativePushToken(storage, userId, platform, token));
}

export function markNativePushTokenSynced(
  storage: StorageLike,
  userId: string,
  platform: NativePushPlatform,
  token: string,
  syncedAt = new Date().toISOString(),
) {
  const state = readTokenSyncState(storage);
  state.syncedAtByKey[createNativePushTokenSyncKey(userId, platform, token)] = syncedAt;
  writeTokenSyncState(storage, state);
}

function writeNativePushTokenState(
  storage: StorageLike,
  key: string,
  userId: string,
  platform: NativePushPlatform,
  token: string,
  source: NativePushTokenState['source'],
) {
  const state: NativePushTokenState = {
    userId,
    platform,
    token,
    source,
    updatedAt: new Date().toISOString(),
  };

  storage.setItem(key, JSON.stringify(state));
}

export function persistCurrentNativePushToken(
  storage: StorageLike,
  userId: string,
  platform: NativePushPlatform,
  token: string,
) {
  writeNativePushTokenState(storage, NATIVE_PUSH_CURRENT_TOKEN_STATE_KEY, userId, platform, token, 'current');
}

export function persistNativePushTokenRefresh(
  storage: StorageLike,
  userId: string,
  platform: NativePushPlatform,
  token: string,
) {
  writeNativePushTokenState(storage, NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY, userId, platform, token, 'refresh');
}

export function clearNativePushTokenSyncState(storage: StorageLike) {
  storage.removeItem(NATIVE_PUSH_TOKEN_SYNC_STATE_KEY);
  storage.removeItem(NATIVE_PUSH_CURRENT_TOKEN_STATE_KEY);
  storage.removeItem(NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY);
}

export function parseNativePushNotificationPayload(payload: unknown): NativePushPayloadParseResult {
  let unverified: NativePushPayloadParseResult | undefined;

  for (const candidate of collectPayloadCandidates(payload)) {
    const result = normalizeNotificationCandidate(candidate);
    if (result?.ok) return result;
    unverified ??= result ?? undefined;
  }

  return unverified ?? {
    ok: false,
    reason: 'Native push payload did not include a full notification object.',
  };
}

export function getForegroundPushHandling(parseResult: NativePushPayloadParseResult): 'hydrate' | 'refresh' {
  return parseResult.ok ? 'hydrate' : 'refresh';
}

export function resolveNativePushDestination(
  destination: unknown,
  fallback = NATIVE_PUSH_NOTIFICATIONS_FALLBACK_PATH,
): string {
  return typeof destination === 'string' && destination.trim() ? destination : fallback;
}

/** The host owns the inbox URL, so its own query and hash stay. */
function withLookupId(href: string, id: string): string {
  const [, path = '', query = '', hash = ''] = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(href) ?? [];
  const params = new URLSearchParams(query);
  params.set('notification_id', id);
  return `${path}?${params}${hash}`;
}

const EMBEDDED_RECORD_KEYS = [
  'notification',
  'notificationPayload',
  'notification_payload',
  'notification_payload_json',
  'native_push_notification',
  'payload',
  'raw',
];
const RECORD_KEYS = ['obj', 'object_id', 'fields', 'content', 'type', 'status', 'user_id', 'created_at', 'updated_at'];

/**
 * The own IDs of the notification records in the push as text, however broken the rest of a
 * record is. Without an embedded record the push data can be the record itself. Then its `id`
 * counts only next to another part of a record: alone it can be the ID of the push message.
 */
function readRecordIds(payload: unknown, parsedRecord: unknown): string[] {
  const message = parseObjectCandidate(payload);
  if (!isRecord(message)) return [];
  const data = parseObjectCandidate(message.data);
  const containers = [message, data].filter(isRecord);
  const embedded = containers
    .flatMap(container => EMBEDDED_RECORD_KEYS.map(key => parseObjectCandidate(container[key])))
    .filter(value => isRecord(value) && value.id !== undefined);
  const flat = containers.filter(container => (
    RECORD_KEYS.some(key => container[key] !== undefined) || (container === data && container.data !== undefined)
  ));
  const ids = [parsedRecord, ...(embedded.length ? embedded : flat)]
    .map(value => (isRecord(value) ? value.id : undefined))
    .filter(id => !isEmptyNotificationId(id))
    .map(id => (typeof id === 'string' ? id : JSON.stringify(id)).replace(/^0+/, ''));
  return [...new Set(ids)];
}

/**
 * The URL of a push tap. A valid record opens its own screen. When it names none, or its IDs are
 * not valid, the inbox looks the record up by `notification_id`. Without that ID the tap opens
 * what the inbox button of the same record opens.
 */
export function resolveNativePushTapHref(
  payload: unknown,
  formatHref: (record: unknown) => string | undefined,
  fallback: string,
): string {
  const result = parseNativePushNotificationPayload(payload);
  const data = parseObjectCandidate(isRecord(payload) ? payload.data : undefined);
  const suppliedId = isRecord(data) && typeof data.notification_id === 'string'
    && toNotificationId(data.notification_id) !== undefined
    ? data.notification_id
    : undefined;
  const record = result.ok ? result.notification : result.unverifiedRecord;
  const recordIds = readRecordIds(payload, record);
  // Nobody can tell which of two records the push is about.
  if (recordIds.length > 1) return fallback;
  // A lookup ID that names another record must not replace the one in the payload.
  const lookupId = recordIds.every(id => id === suppliedId) ? suppliedId : undefined;
  const lookupHref = lookupId ? withLookupId(fallback, lookupId) : fallback;

  if (!record || (!result.ok && lookupId)) return lookupHref;
  try {
    const href = resolveNativePushDestination(formatHref(record), fallback);
    return href === fallback ? lookupHref : href;
  } catch {
    return lookupHref;
  }
}
