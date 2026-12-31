import { describe, expect, it } from 'vitest';
import {
  clearNativePushTokenSyncState,
  getNativePushPlatform,
  hasSyncedNativePushToken,
  isAndroidCapacitorRuntime,
  isNativePushCapacitorRuntime,
  markNativePushTokenSynced,
  NATIVE_PUSH_NOTIFICATIONS_FALLBACK_PATH,
  persistExplainerDecision,
  persistPermissionDecision,
  readExplainerDecision,
  readPermissionDecision,
  resolveNativePushDestination,
  resolveNativePushFlowAction,
  resolveNativePushTapHref,
  shouldSubscribeNativePushToken,
} from '../nativePushCore.ts';

function createStorage() {
  const items = new Map<string, string>();

  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  };
}

describe('nativePushCore', () => {
  it('detects Android and iOS Capacitor runtime as native push eligible', () => {
    expect(isAndroidCapacitorRuntime({
      isNativePlatform: true,
      platform: 'android',
      isMessagingPluginAvailable: true,
    })).toBe(true);

    expect(isNativePushCapacitorRuntime({
      isNativePlatform: true,
      platform: 'android',
      isMessagingPluginAvailable: true,
    })).toBe(true);
    expect(getNativePushPlatform({
      isNativePlatform: true,
      platform: 'android',
      isMessagingPluginAvailable: true,
    })).toBe('android');

    expect(isNativePushCapacitorRuntime({
      isNativePlatform: true,
      platform: 'ios',
      isMessagingPluginAvailable: true,
    })).toBe(true);
    expect(getNativePushPlatform({
      isNativePlatform: true,
      platform: 'ios',
      isMessagingPluginAvailable: true,
    })).toBe('ios');

    expect(isAndroidCapacitorRuntime({
      isNativePlatform: false,
      platform: 'web',
      isMessagingPluginAvailable: true,
    })).toBe(false);

    expect(isNativePushCapacitorRuntime({
      isNativePlatform: false,
      platform: 'web',
      isMessagingPluginAvailable: true,
    })).toBe(false);

    expect(isNativePushCapacitorRuntime({
      isNativePlatform: true,
      platform: 'android',
      isMessagingPluginAvailable: false,
    })).toBe(false);
  });

  it('resolves consent and permission flow transitions', () => {
    expect(resolveNativePushFlowAction({
      isEligible: false,
      isAuthenticated: true,
    })).toBe('noop');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: false,
    })).toBe('noop');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: true,
    })).toBe('show-explainer');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: true,
      explainerDecision: 'deferred',
    })).toBe('show-explainer');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: true,
      explainerDecision: 'rejected',
    })).toBe('noop');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: true,
      explainerDecision: 'accepted',
    })).toBe('request-permission');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: true,
      explainerDecision: 'accepted',
      permissionDecision: 'denied',
    })).toBe('noop');

    expect(resolveNativePushFlowAction({
      isEligible: true,
      isAuthenticated: true,
      explainerDecision: 'accepted',
      permissionDecision: 'granted',
    })).toBe('register');
  });

  it('persists explainer and permission decisions separately', () => {
    const storage = createStorage();

    expect(readExplainerDecision(storage)).toBeNull();
    expect(readPermissionDecision(storage)).toBeNull();

    persistExplainerDecision(storage, 'deferred');
    persistPermissionDecision(storage, 'denied');

    expect(readExplainerDecision(storage)).toBe('deferred');
    expect(readPermissionDecision(storage)).toBe('denied');
  });

  it('deduplicates token subscription by authenticated user, platform, and token', () => {
    const storage = createStorage();

    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(true);
    expect(hasSyncedNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(false);

    markNativePushTokenSynced(storage, 'user-1', 'android', 'token-1', '2026-04-15T00:00:00.000Z');

    expect(hasSyncedNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(true);
    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(false);
    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'ios', 'token-1')).toBe(true);
    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'android', 'token-2')).toBe(true);
    expect(shouldSubscribeNativePushToken(storage, 'user-2', 'android', 'token-1')).toBe(true);

    clearNativePushTokenSyncState(storage);

    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(true);
  });

  it('keeps retry open until a token is marked as synced', () => {
    const storage = createStorage();

    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(true);
    expect(shouldSubscribeNativePushToken(storage, 'user-1', 'android', 'token-1')).toBe(true);
  });

  it.each([
    ['its notification ID', { notification_id: '9101' }, '/inbox?tab=all&notification_id=9101#top'],
    // Only `notification_id` counts, whatever else the push holds.
    ['its notification ID, not a record inside it', { notification_id: '9101', id: '9102', notification: '{"id":9103}' }, '/inbox?tab=all&notification_id=9101#top'],
    ['no notification ID', { id: '9102', notification: '{"id":9103}' }, '/inbox?tab=all#top'],
    ['a malformed notification ID', { notification_id: '1&redirect=/wallet' }, '/inbox?tab=all#top'],
    ['no data', undefined, '/inbox?tab=all#top'],
  ])('opens the inbox for a push with %s', (_, data, expected) => {
    expect(resolveNativePushTapHref({ id: 'firebase-message', data }, '/inbox?tab=all#top')).toBe(expected);
  });

  it('uses the notifications fallback when tap route resolution has no destination', () => {
    expect(resolveNativePushDestination('', NATIVE_PUSH_NOTIFICATIONS_FALLBACK_PATH))
      .toBe('/dashboard/notifications');

    expect(resolveNativePushDestination('https://www.webdevelop.biz/dashboard/profile/55/wallet'))
      .toBe('https://www.webdevelop.biz/dashboard/profile/55/wallet');
  });
});
