/* @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hasSyncedNativePushToken,
  markNativePushTokenSynced,
  NATIVE_PUSH_CURRENT_TOKEN_STATE_KEY,
  NATIVE_PUSH_EXPLAINER_STATE_KEY,
  NATIVE_PUSH_PERMISSION_STATE_KEY,
  NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY,
  NATIVE_PUSH_TOKEN_SYNC_STATE_KEY,
  persistCurrentNativePushToken,
  persistNativePushTokenRefresh,
  persistExplainerDecision,
  persistPermissionDecision,
} from "../nativePushCore.ts";

type ListenerCallback = (payload: any) => void;
type ImportBridgeOptions = {
  install?: boolean;
};

const validNotification = {
  id: 101,
  user_id: 55,
  content: "Wallet balance changed",
  status: "unread",
  type: "wallet",
  created_at: "2026-03-31T14:03:32.739576+00:00",
  updated_at: "2026-03-31T14:03:32.739576+00:00",
  data: {
    obj: "wallet",
    object_id: 55,
    fields: {
      object_id: 55,
      profile: {
        id: 55,
      },
    },
  },
};

const hoisted = vi.hoisted(() => {
  const listeners: Record<string, ListenerCallback[]> = {};
  const appListenerRemoveMocks: Array<ReturnType<typeof vi.fn>> = [];
  const listenerRemoveMocks: Array<ReturnType<typeof vi.fn>> = [];

  const addListenerMock = vi.fn(
    (eventName: string, callback: ListenerCallback) => {
      const eventListeners = listeners[eventName] ?? [];
      eventListeners.push(callback);
      listeners[eventName] = eventListeners;

      const remove = vi.fn(async () => {
        const listenerIndex = eventListeners.indexOf(callback);

        if (listenerIndex >= 0) {
          eventListeners.splice(listenerIndex, 1);
        }
      });
      listenerRemoveMocks.push(remove);

      return Promise.resolve({ remove });
    },
  );

  return {
    addListenerMock,
    appListenerRemoveMocks,
    appAddListenerMock: vi.fn(
      (eventName: string, callback: ListenerCallback) => {
        const eventListeners = listeners[eventName] ?? [];
        eventListeners.push(callback);
        listeners[eventName] = eventListeners;
        const remove = vi.fn(async () => undefined);
        appListenerRemoveMocks.push(remove);
        listenerRemoveMocks.push(remove);
        return Promise.resolve({ remove });
      },
    ),
    checkPermissionsMock: vi.fn(() => Promise.resolve({ receive: "granted" })),
    createChannelMock: vi.fn(() => Promise.resolve()),
    deleteTokenMock: vi.fn(() => Promise.resolve()),
    getPlatformMock: vi.fn(() => "android"),
    getTokenMock: vi.fn(() => Promise.resolve({ token: "native-token-1" })),
    globalAlertShowMock: vi.fn(),
    isNativePlatformMock: vi.fn(() => true),
    isPluginAvailableMock: vi.fn(
      (pluginName: string) =>
        pluginName === "FirebaseMessaging" ||
        pluginName === "LocalNotifications",
    ),
    listenerRemoveMocks,
    listeners,
    localAddListenerMock: vi.fn(
      (eventName: string, callback: ListenerCallback) => {
        const eventListeners = listeners[eventName] ?? [];
        eventListeners.push(callback);
        listeners[eventName] = eventListeners;
        const remove = vi.fn(async () => undefined);
        listenerRemoveMocks.push(remove);
        return Promise.resolve({ remove });
      },
    ),
    localCheckPermissionsMock: vi.fn(() =>
      Promise.resolve({ display: "granted" }),
    ),
    localCreateChannelMock: vi.fn(() => Promise.resolve()),
    localRequestPermissionsMock: vi.fn(() =>
      Promise.resolve({ display: "granted" }),
    ),
    localScheduleMock: vi.fn(() => Promise.resolve({ notifications: [] })),
    reportErrorMock: vi.fn(),
    requestPermissionsMock: vi.fn(() =>
      Promise.resolve({ receive: "granted" }),
    ),
    subscribeDeviceMock: vi.fn(() => Promise.resolve()),
  };
});

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    getPlatform: hoisted.getPlatformMock,
    isNativePlatform: hoisted.isNativePlatformMock,
    isPluginAvailable: hoisted.isPluginAvailableMock,
  },
}));

vi.mock("@capacitor-firebase/messaging", () => ({
  FirebaseMessaging: {
    addListener: hoisted.addListenerMock,
    checkPermissions: hoisted.checkPermissionsMock,
    createChannel: hoisted.createChannelMock,
    deleteToken: hoisted.deleteTokenMock,
    getToken: hoisted.getTokenMock,
    requestPermissions: hoisted.requestPermissionsMock,
  },
  Importance: {
    High: 4,
  },
  Visibility: {
    Public: 1,
  },
}));

vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    addListener: hoisted.localAddListenerMock,
    checkPermissions: hoisted.localCheckPermissionsMock,
    createChannel: hoisted.localCreateChannelMock,
    requestPermissions: hoisted.localRequestPermissionsMock,
    schedule: hoisted.localScheduleMock,
  },
}));

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: hoisted.appAddListenerMock,
  },
}));

vi.mock("@global-torque/invest-runtime/error/errorReporting", () => ({
  reportError: hoisted.reportErrorMock,
}));

vi.mock('../../globalAlert/useGlobalAlert', () => ({
  useGlobalAlert: () => ({
    show: hoisted.globalAlertShowMock,
  }),
}));

// The real useCookies registers a universal-cookie change listener that polls
// document.cookie on an interval nothing in this test ever disposes; the
// leaked timer then fires after environment teardown and fails the run with
// an uncaught "document is not defined".
vi.mock("@vueuse/integrations/useCookies", () => ({
  useCookies: () => ({
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn(),
  }),
}));

function createStorage(): Storage {
  const items = new Map<string, string>();

  return {
    get length() {
      return items.size;
    },
    clear: () => {
      items.clear();
    },
    getItem: (key: string) => items.get(key) ?? null,
    key: (index: number) => Array.from(items.keys())[index] ?? null,
    removeItem: (key: string) => {
      items.delete(key);
    },
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });

  return { promise, reject, resolve };
}

let resetCurrentInvestmentConfig: (() => void) | null = null;
let cleanupCurrentBridge: (() => Promise<void>) | null = null;
let originalLocation: Location;

function resetMockState() {
  hoisted.reportErrorMock.mockClear();
  hoisted.globalAlertShowMock.mockClear();

  for (const eventName of Object.keys(hoisted.listeners)) {
    hoisted.listeners[eventName] = [];
  }

  hoisted.appListenerRemoveMocks.length = 0;
  hoisted.listenerRemoveMocks.length = 0;
  hoisted.addListenerMock.mockClear();
  hoisted.appAddListenerMock.mockClear();
  hoisted.checkPermissionsMock.mockClear();
  hoisted.createChannelMock.mockClear();
  hoisted.deleteTokenMock.mockClear();
  hoisted.getPlatformMock.mockClear();
  hoisted.getTokenMock.mockClear();
  hoisted.isNativePlatformMock.mockClear();
  hoisted.isPluginAvailableMock.mockClear();
  hoisted.localAddListenerMock.mockClear();
  hoisted.localCheckPermissionsMock.mockReset();
  hoisted.localCreateChannelMock.mockClear();
  hoisted.localRequestPermissionsMock.mockReset();
  hoisted.localScheduleMock.mockClear();
  hoisted.requestPermissionsMock.mockClear();
  hoisted.subscribeDeviceMock.mockReset();

  hoisted.checkPermissionsMock.mockResolvedValue({ receive: "granted" });
  hoisted.getPlatformMock.mockReturnValue("android");
  hoisted.getTokenMock.mockResolvedValue({ token: "native-token-1" });
  hoisted.isNativePlatformMock.mockReturnValue(true);
  hoisted.isPluginAvailableMock.mockImplementation(
    (pluginName: string) =>
      pluginName === "FirebaseMessaging" || pluginName === "LocalNotifications",
  );
  hoisted.localCheckPermissionsMock.mockResolvedValue({ display: "granted" });
  hoisted.localRequestPermissionsMock.mockResolvedValue({
    display: "granted",
  });
  hoisted.requestPermissionsMock.mockResolvedValue({ receive: "granted" });
  hoisted.subscribeDeviceMock.mockResolvedValue();
}

async function importBridgeWithFreshConfig({
  install = true,
}: ImportBridgeOptions = {}) {
  vi.resetModules();

  const pinia = await import("pinia");
  const activePinia = pinia.createPinia();
  const runtimeAdapters =
    await import("@global-torque/invest-runtime/adapters");
  const runtimeConfig = await import("@global-torque/invest-runtime/config");
  const session = await import("@global-torque/invest-runtime/session");

  pinia.setActivePinia(activePinia);
  runtimeAdapters.resetInvestRuntimeAdaptersForTests();
  runtimeConfig.resetInvestRuntimeConfigForTests();
  setUserApiUrl(runtimeConfig);
  resetCurrentInvestmentConfig = () => {
    runtimeAdapters.resetInvestRuntimeAdaptersForTests();
    runtimeConfig.resetInvestRuntimeConfigForTests();
  };

  const bridge = await import("@global-torque/invest-runtime/native-push");
  if (install) {
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
  }
  cleanupCurrentBridge = async () => {
    await bridge.cleanupNativePushBridgeOnLogout();
    bridge.uninstallNativePushBridge();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  session.useSessionStore(activePinia).updateSession({
    active: true,
    expires_at: "2026-12-31T00:00:00.000Z",
    id: "session-1",
    identity: {
      id: "user-1",
      traits: {},
    },
  } as never);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return {
    bridge,
    pinia,
    runtimeAdapters,
    runtimeConfig,
    session,
  };
}

function setUserApiUrl(
  runtimeConfig: typeof import("@global-torque/invest-runtime/config"),
) {
  runtimeConfig.setInvestRuntimeConfig({
    env: "test",
    isDev: true,
    isStaticSite: false,
    enableAnalytics: false,
    cookieDomain: "",
    urls: {
      frontend: "",
      dashboard: "",
      static: "",
      cryptoWalletScan: "",
      api: {
        user: "https://user.example.test",
      },
    },
    brand: {
      title: "Test",
      description: "Test",
    },
    thirdParty: {},
  });
}

describe("nativePushBridge", () => {
  beforeEach(() => {
    resetMockState();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: createStorage(),
    });
    originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        href: "https://www.torque.investments/dashboard",
        assign: vi.fn(),
      },
    });
  });

  afterEach(async () => {
    await cleanupCurrentBridge?.();
    cleanupCurrentBridge = null;
    resetCurrentInvestmentConfig?.();
    resetCurrentInvestmentConfig = null;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  it("keeps every native entrypoint inert without the configured subscription callback", async () => {
    const { bridge } = await importBridgeWithFreshConfig({ install: false });
    const storage = window.localStorage;

    bridge.installNativePushBridge();

    persistCurrentNativePushToken(
      storage,
      "user-1",
      "android",
      "native-token-1",
    );
    persistNativePushTokenRefresh(
      storage,
      "user-1",
      "android",
      "native-token-2",
    );
    markNativePushTokenSynced(
      storage,
      "user-1",
      "android",
      "native-token-1",
    );
    persistExplainerDecision(storage, "accepted");
    persistPermissionDecision(storage, "granted");

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "not-configured",
    );
    await expect(bridge.shouldShowNativePushExplainer()).resolves.toBe(false);
    await expect(
      bridge.shouldShowNativePushPermissionButton(),
    ).resolves.toBe(false);
    expect("InvestNativePush" in window).toBe(false);

    window.dispatchEvent(
      new CustomEvent("invest:native-push:request-permission"),
    );
    await bridge.cleanupNativePushBridgeOnLogout();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(storage.getItem(NATIVE_PUSH_TOKEN_SYNC_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_CURRENT_TOKEN_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_EXPLAINER_STATE_KEY)).toBe("accepted");
    expect(storage.getItem(NATIVE_PUSH_PERMISSION_STATE_KEY)).toBe("granted");
    expect(hoisted.appAddListenerMock).not.toHaveBeenCalled();
    expect(hoisted.addListenerMock).not.toHaveBeenCalled();
    expect(hoisted.checkPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.getTokenMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();
    expect(hoisted.deleteTokenMock).not.toHaveBeenCalled();
    expect(hoisted.localAddListenerMock).not.toHaveBeenCalled();
  });

  it("clears token cache for an installed owner before native acquisition", async () => {
    hoisted.isNativePlatformMock.mockReturnValue(false);
    hoisted.getPlatformMock.mockReturnValue("web");
    const { bridge } = await importBridgeWithFreshConfig();
    const storage = window.localStorage;

    persistCurrentNativePushToken(
      storage,
      "user-1",
      "android",
      "native-token-1",
    );
    persistNativePushTokenRefresh(
      storage,
      "user-1",
      "android",
      "native-token-2",
    );
    markNativePushTokenSynced(
      storage,
      "user-1",
      "android",
      "native-token-1",
    );
    persistExplainerDecision(storage, "accepted");
    persistPermissionDecision(storage, "granted");

    await bridge.cleanupNativePushBridgeOnLogout();

    expect(storage.getItem(NATIVE_PUSH_TOKEN_SYNC_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_CURRENT_TOKEN_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_EXPLAINER_STATE_KEY)).toBe("accepted");
    expect(storage.getItem(NATIVE_PUSH_PERMISSION_STATE_KEY)).toBe("granted");
    expect(hoisted.addListenerMock).not.toHaveBeenCalled();
    expect(hoisted.appAddListenerMock).not.toHaveBeenCalled();
    expect(hoisted.checkPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.getTokenMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();
    expect(hoisted.deleteTokenMock).not.toHaveBeenCalled();
    expect(hoisted.localAddListenerMock).not.toHaveBeenCalled();
  });

  it("uses the configured SDK subscription callback for the Firebase Messaging token", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);

    const result = await bridge.requestNativePushPermissionConsent();

    expect(result).toBe("registered");
    expect(hoisted.getTokenMock).toHaveBeenCalledTimes(1);
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledWith("native-token-1");
    expect(hoisted.createChannelMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "invest-pro-default",
      }),
    );
    expect(hoisted.localCreateChannelMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "invest-pro-default",
      }),
    );
    expect(hoisted.reportErrorMock).not.toHaveBeenCalled();
  });

  it("deduplicates competing registration checks for one lifetime", async () => {
    const { bridge } = await importBridgeWithFreshConfig();
    const token = createDeferred<{ token: string }>();
    hoisted.getTokenMock.mockImplementationOnce(() => token.promise);

    const firstRegistration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.getTokenMock).toHaveBeenCalledOnce();
    });

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "already-in-flight",
    );
    token.resolve({ token: "native-token-1" });

    await expect(firstRegistration).resolves.toBe("registered");
    expect(hoisted.getTokenMock).toHaveBeenCalledOnce();
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
  });

  it("does not re-register for equivalent session metadata", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    await bridge.requestNativePushPermissionConsent();

    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-1",
      identity: {
        id: "user-1",
        traits: { refreshed: true },
      },
    } as never);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
  });

  it("continues replacement registration while a stale resume listener is still adding", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig({
      install: false,
    });
    const staleResumeListener = createDeferred<{
      remove: () => Promise<void>;
    }>();
    hoisted.appAddListenerMock.mockImplementationOnce(
      () => staleResumeListener.promise,
    );
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });

    await vi.waitFor(() => {
      expect(hoisted.appAddListenerMock).toHaveBeenCalledOnce();
    });

    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-2",
        traits: {},
      },
    } as never);

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.getTokenMock).toHaveBeenCalledOnce();
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();

    staleResumeListener.resolve({ remove: vi.fn(async () => undefined) });
    await vi.waitFor(() => {
      expect(hoisted.appAddListenerMock).toHaveBeenCalledTimes(2);
    });
  });

  it("retries a failed resume-listener removal without blocking replacement registration", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    await bridge.requestNativePushPermissionConsent();
    const oldResumeRemove = hoisted.appListenerRemoveMocks[0];
    oldResumeRemove.mockRejectedValueOnce(new Error("resume remove failed"));

    await bridge.cleanupNativePushBridgeOnLogout();
    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-2",
        traits: {},
      },
    } as never);

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => {
      expect(oldResumeRemove).toHaveBeenCalledTimes(2);
    });
  });

  it("installs one replacement resume listener after competing waits for removal", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig({
      install: false,
    });
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
    await bridge.requestNativePushPermissionConsent();
    const oldResumeRemove = hoisted.appListenerRemoveMocks[0];
    const oldResumeRemoval = createDeferred<void>();
    oldResumeRemove.mockImplementationOnce(() => oldResumeRemoval.promise);

    const oldCleanup = bridge.cleanupNativePushBridgeOnLogout();
    session.useSessionStore().resetAll();
    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-2",
        traits: {},
      },
    } as never);

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.appAddListenerMock).toHaveBeenCalledOnce();

    oldResumeRemoval.resolve();
    await oldCleanup;
    await vi.waitFor(() => {
      expect(hoisted.appAddListenerMock).toHaveBeenCalledTimes(2);
    });
    const replacementResumeRemove = hoisted.appListenerRemoveMocks.at(-1);

    await bridge.cleanupNativePushBridgeOnLogout();
    expect(replacementResumeRemove).toHaveBeenCalledOnce();
  });

  it("does not let a stale messaging failure remove the replacement resume listener", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig({
      install: false,
    });
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
    const staleMessagingListener = createDeferred<{
      remove: () => Promise<void>;
    }>();
    hoisted.addListenerMock.mockImplementationOnce(
      () => staleMessagingListener.promise,
    );

    const oldRegistration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.addListenerMock).toHaveBeenCalledOnce();
    });

    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-2",
        traits: {},
      },
    } as never);
    const replacementRegistration = bridge.requestNativePushPermissionConsent();

    await vi.waitFor(() => {
      expect(hoisted.appAddListenerMock).toHaveBeenCalledTimes(2);
    });
    const replacementResumeRemove = hoisted.appListenerRemoveMocks[1];
    staleMessagingListener.reject(new Error("stale messaging listener failed"));

    await expect(oldRegistration).resolves.toBe("not-eligible");
    await expect(replacementRegistration).resolves.toBe("registered");
    expect(replacementResumeRemove).not.toHaveBeenCalled();
  });

  it("stops before token retrieval when requested OS permission is denied", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    hoisted.checkPermissionsMock.mockResolvedValue({ receive: "prompt" });
    hoisted.requestPermissionsMock.mockResolvedValue({ receive: "denied" });

    const result = await bridge.requestNativePushPermissionConsent();

    expect(result).toBe("permission-not-granted");
    expect(hoisted.requestPermissionsMock).toHaveBeenCalledTimes(1);
    expect(hoisted.getTokenMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();
  });

  it("no-ops in unsupported browser sessions", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    hoisted.isNativePlatformMock.mockReturnValue(false);
    hoisted.getPlatformMock.mockReturnValue("web");

    const result = await bridge.requestNativePushPermissionConsent();

    expect(result).toBe("not-eligible");
    expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.getTokenMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();
  });

  it("no-ops before an authenticated session is hydrated", async () => {
    const { bridge, runtimeConfig, session } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    session.useSessionStore().resetAll();

    const result = await bridge.requestNativePushPermissionConsent();

    expect(result).toBe("not-authenticated");
    expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.getTokenMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();
  });

  it("reports token retrieval failures and allows a later retry", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    hoisted.getTokenMock
      .mockRejectedValueOnce(new Error("FCM token unavailable"))
      .mockResolvedValueOnce({ token: "native-token-1" });

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "setup-failed",
    );

    expect(hoisted.reportErrorMock).toHaveBeenCalledWith(
      expect.any(Error),
      "Failed to enable push notifications",
      expect.objectContaining({ source: "nativePush" }),
    );
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a failed subscription visible and retries it without another OS prompt", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    const subscription = createDeferred<void>();
    hoisted.subscribeDeviceMock
      .mockImplementationOnce(() => subscription.promise)
      .mockResolvedValueOnce();
    const enrollment = bridge.useNativePushEnrollmentState();

    const registration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    });
    expect(enrollment.value).toEqual({
      available: true,
      consent: "accepted",
      permission: "granted",
      phase: "subscribing",
    });
    subscription.reject(new Error("subscription failed"));

    await expect(registration).resolves.toBe(
      "subscription-failed",
    );

    expect(hoisted.reportErrorMock).toHaveBeenCalledWith(
      expect.any(Error),
      "Failed to subscribe this device for push notifications",
      expect.objectContaining({ source: "nativePush" }),
    );
    expect(enrollment.value).toEqual({
      available: true,
      consent: "accepted",
      permission: "granted",
      phase: "subscription-failed",
    });
    await expect(bridge.shouldShowNativePushPermissionButton()).resolves.toBe(
      true,
    );

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
    expect(enrollment.value.phase).toBe("subscribed");
  });

  it.each([
    {
      name: "after the newer subscription fails",
      resolveInitialBeforeRefreshFailure: false,
    },
    {
      name: "while the newer subscription is pending",
      resolveInitialBeforeRefreshFailure: true,
    },
  ])(
    "does not let an older initial subscription commit over a newer observation $name",
    async ({ resolveInitialBeforeRefreshFailure }) => {
      const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
      setUserApiUrl(runtimeConfig);
      const initialSubscription = createDeferred<void>();
      const refreshSubscription = createDeferred<void>();
      hoisted.getTokenMock
        .mockResolvedValueOnce({ token: "native-token-1" })
        .mockResolvedValueOnce({ token: "native-token-2" })
        .mockResolvedValue({ token: "native-token-2" });
      hoisted.subscribeDeviceMock
        .mockImplementationOnce(() => initialSubscription.promise)
        .mockImplementationOnce(() => refreshSubscription.promise)
        .mockResolvedValueOnce();
      const enrollment = bridge.useNativePushEnrollmentState();

      const initialRegistration = bridge.requestNativePushPermissionConsent();
      await vi.waitFor(() => {
        expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
      });

      hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });
      await vi.waitFor(() => {
        expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
      });
      expect(hoisted.subscribeDeviceMock).toHaveBeenLastCalledWith(
        "native-token-2",
      );
      expect(enrollment.value.phase).toBe("subscribing");
      expect(
        hasSyncedNativePushToken(
          window.localStorage,
          "user-1",
          "android",
          "native-token-2",
        ),
      ).toBe(false);

      if (resolveInitialBeforeRefreshFailure) {
        initialSubscription.resolve();
        await expect(initialRegistration).resolves.toBe("not-eligible");
        expect(enrollment.value.phase).toBe("subscribing");
      }

      refreshSubscription.reject(new Error("newer subscription failed"));
      await vi.waitFor(() => {
        expect(enrollment.value.phase).toBe("subscription-failed");
      });

      if (!resolveInitialBeforeRefreshFailure) {
        initialSubscription.resolve();
        await expect(initialRegistration).resolves.toBe("not-eligible");
      }

      expect(enrollment.value.phase).toBe("subscription-failed");
      expect(
        hasSyncedNativePushToken(
          window.localStorage,
          "user-1",
          "android",
          "native-token-1",
        ),
      ).toBe(true);
      expect(
        hasSyncedNativePushToken(
          window.localStorage,
          "user-1",
          "android",
          "native-token-2",
        ),
      ).toBe(false);
      await expect(bridge.shouldShowNativePushPermissionButton()).resolves.toBe(
        true,
      );

      await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
        "registered",
      );
      expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
      expect(enrollment.value.phase).toBe("subscribed");
      expect(
        hasSyncedNativePushToken(
          window.localStorage,
          "user-1",
          "android",
          "native-token-2",
        ),
      ).toBe(true);
    },
  );

  it("shares an acknowledged token sync with a newer observation of the same token", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    const initialSubscription = createDeferred<void>();
    const lateRefreshSubscription = createDeferred<void>();
    hoisted.getTokenMock
      .mockResolvedValueOnce({ token: "native-token-1" })
      .mockResolvedValueOnce({ token: "native-token-2" })
      .mockResolvedValueOnce({ token: "native-token-1" });
    hoisted.subscribeDeviceMock
      .mockImplementationOnce(() => initialSubscription.promise)
      .mockImplementationOnce(() => lateRefreshSubscription.promise);
    const enrollment = bridge.useNativePushEnrollmentState();

    const initialRegistration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    });

    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });

    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });
    await vi.waitFor(() => {
      expect(hoisted.getTokenMock).toHaveBeenCalledTimes(3);
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });
    expect(enrollment.value.phase).toBe("subscribing");
    expect(
      hasSyncedNativePushToken(
        window.localStorage,
        "user-1",
        "android",
        "native-token-1",
      ),
    ).toBe(false);

    initialSubscription.resolve();
    await expect(initialRegistration).resolves.toBe("not-eligible");
    await vi.waitFor(() => {
      expect(enrollment.value.phase).toBe("subscribed");
    });
    expect(
      hasSyncedNativePushToken(
        window.localStorage,
        "user-1",
        "android",
        "native-token-1",
      ),
    ).toBe(true);

    lateRefreshSubscription.reject(new Error("late refresh failed"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(enrollment.value.phase).toBe("subscribed");
  });

  it("does not let an older refresh failure overwrite a newer refresh success", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    const olderRefreshSubscription = createDeferred<void>();
    hoisted.getTokenMock
      .mockResolvedValueOnce({ token: "native-token-1" })
      .mockResolvedValueOnce({ token: "native-token-2" })
      .mockResolvedValueOnce({ token: "native-token-3" });
    hoisted.subscribeDeviceMock
      .mockResolvedValueOnce()
      .mockImplementationOnce(() => olderRefreshSubscription.promise)
      .mockResolvedValueOnce();
    const enrollment = bridge.useNativePushEnrollmentState();

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );

    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });
    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(3);
      expect(enrollment.value.phase).toBe("subscribed");
    });

    olderRefreshSubscription.reject(new Error("older refresh failed"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(enrollment.value.phase).toBe("subscribed");
    expect(hoisted.reportErrorMock).not.toHaveBeenCalledWith(
      expect.any(Error),
      "Failed to subscribe refreshed push token",
      expect.objectContaining({ source: "nativePush" }),
    );
  });

  it("offers explicit consent when Android permission is already granted and preserves rejection", async () => {
    const { bridge } = await importBridgeWithFreshConfig();

    await expect(bridge.shouldShowNativePushExplainer()).resolves.toBe(true);
    bridge.rejectNativePushExplainer();

    await expect(bridge.shouldShowNativePushExplainer()).resolves.toBe(false);
    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "explainer-not-accepted",
    );
    expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.getTokenMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();
  });

  it("does not commit a stale subscription completion to enrollment state", async () => {
    const { bridge } = await importBridgeWithFreshConfig();
    const subscription = createDeferred<void>();
    hoisted.subscribeDeviceMock.mockImplementationOnce(() => subscription.promise);
    const enrollment = bridge.useNativePushEnrollmentState();

    const registration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(enrollment.value.phase).toBe("subscribing");
    });

    const cleanup = bridge.cleanupNativePushBridgeOnLogout();
    expect(enrollment.value.phase).toBe("idle");
    subscription.resolve();

    await expect(registration).resolves.toBe("not-eligible");
    await cleanup;
    expect(enrollment.value.phase).toBe("idle");
  });

  it("rechecks permission and token state on active app resume", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);

    await bridge.requestNativePushPermissionConsent();
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(1);

    hoisted.getTokenMock.mockResolvedValue({ token: "native-token-2" });
    hoisted.listeners.appStateChange?.[0]?.({ isActive: true });

    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });
    expect(hoisted.subscribeDeviceMock).toHaveBeenLastCalledWith(
      "native-token-2",
    );
  });

  it("shows the explainer again after a deferred dismissal", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    hoisted.checkPermissionsMock.mockResolvedValue({ receive: "prompt" });

    bridge.deferNativePushExplainer();

    await expect(bridge.shouldShowNativePushExplainer()).resolves.toBe(true);
  });

  it("returns false when a stale explainer permission query rejects", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    const permissionStatus = createDeferred<{ receive: string }>();
    hoisted.checkPermissionsMock.mockImplementationOnce(
      () => permissionStatus.promise,
    );

    const visibility = bridge.shouldShowNativePushExplainer();
    await vi.waitFor(() => {
      expect(hoisted.checkPermissionsMock).toHaveBeenCalledOnce();
    });
    session.useSessionStore().resetAll();
    permissionStatus.reject(new Error("permission query failed"));

    await expect(visibility).resolves.toBe(false);
  });

  it("returns false when a stale permission-button query rejects", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    const permissionStatus = createDeferred<{ receive: string }>();
    hoisted.checkPermissionsMock.mockImplementationOnce(
      () => permissionStatus.promise,
    );

    const visibility = bridge.shouldShowNativePushPermissionButton();
    await vi.waitFor(() => {
      expect(hoisted.checkPermissionsMock).toHaveBeenCalledOnce();
    });
    session.useSessionStore().resetAll();
    permissionStatus.reject(new Error("permission query failed"));

    await expect(visibility).resolves.toBe(false);
  });

  it("preserves permission-query rejection for the current owner", async () => {
    const { bridge } = await importBridgeWithFreshConfig();
    hoisted.checkPermissionsMock.mockRejectedValueOnce(
      new Error("permission query failed"),
    );

    await expect(bridge.shouldShowNativePushPermissionButton()).rejects.toThrow(
      "permission query failed",
    );
  });

  it("reports a refresh setup failure when the localStorage getter throws", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );

    const storage = window.localStorage;
    const enrollment = bridge.useNativePushEnrollmentState();
    hoisted.getTokenMock.mockResolvedValue({ token: "native-token-2" });
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => {
        throw new Error("localStorage unavailable");
      },
    });
    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });

    await vi.waitFor(() => {
      expect(enrollment.value.phase).toBe("setup-failed");
    });
    expect(enrollment.value).toMatchObject({
      available: true,
      consent: "accepted",
      permission: "granted",
      phase: "setup-failed",
    });
    expect(hoisted.reportErrorMock).toHaveBeenCalledWith(
      expect.any(Error),
      "Failed to refresh native push token",
      expect.objectContaining({ source: "nativePush" }),
    );
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    expect(storage.getItem(NATIVE_PUSH_EXPLAINER_STATE_KEY)).toBe("accepted");
    expect(storage.getItem(NATIVE_PUSH_PERMISSION_STATE_KEY)).toBe("granted");

    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: storage,
    });

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    expect(enrollment.value.phase).toBe("subscribed");
    expect(
      hasSyncedNativePushToken(
        storage,
        "user-1",
        "android",
        "native-token-2",
      ),
    ).toBe(true);
  });

  it("reports a refresh setup failure when refresh persistence exceeds storage quota", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );

    const storage = window.localStorage;
    const enrollment = bridge.useNativePushEnrollmentState();
    const originalSetItem = storage.setItem.bind(storage);
    const setItem = vi.spyOn(storage, "setItem").mockImplementation(
      (key, value) => {
        if (key === NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY) {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        originalSetItem(key, value);
      },
    );
    hoisted.getTokenMock.mockResolvedValue({ token: "native-token-2" });
    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });

    await vi.waitFor(() => {
      expect(enrollment.value.phase).toBe("setup-failed");
    });
    setItem.mockRestore();

    expect(enrollment.value).toMatchObject({
      available: true,
      consent: "accepted",
      permission: "granted",
      phase: "setup-failed",
    });
    expect(hoisted.reportErrorMock).toHaveBeenCalledWith(
      expect.any(DOMException),
      "Failed to refresh native push token",
      expect.objectContaining({ source: "nativePush" }),
    );
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    expect(storage.getItem(NATIVE_PUSH_TOKEN_REFRESH_STATE_KEY)).toBeNull();
    expect(storage.getItem(NATIVE_PUSH_EXPLAINER_STATE_KEY)).toBe("accepted");
    expect(storage.getItem(NATIVE_PUSH_PERMISSION_STATE_KEY)).toBe("granted");

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(hoisted.requestPermissionsMock).not.toHaveBeenCalled();
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    expect(enrollment.value.phase).toBe("subscribed");
    expect(
      hasSyncedNativePushToken(
        storage,
        "user-1",
        "android",
        "native-token-2",
      ),
    ).toBe(true);
  });

  it("reacquires changed tokens after tokenReceived without trusting its payload", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);

    await bridge.requestNativePushPermissionConsent();

    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(1);

    hoisted.getTokenMock.mockResolvedValue({ token: "native-token-2" });
    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });

    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });

    hoisted.listeners.tokenReceived?.[0]?.({ token: "untrusted-token" });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    expect(hoisted.subscribeDeviceMock).toHaveBeenLastCalledWith(
      "native-token-2",
    );
  });

  it("hydrates full foreground payloads and schedules Android foreground display", async () => {
    const { bridge, runtimeAdapters, runtimeConfig } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    const updateNotificationsData = vi.fn();
    const refreshNotifications = vi.fn();
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData,
        refreshNotifications,
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-1",
        title: "Wallet update",
        body: "Wallet balance changed",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });

    await vi.waitFor(() => {
      expect(updateNotificationsData).toHaveBeenCalledTimes(1);
      expect(hoisted.localScheduleMock).toHaveBeenCalledTimes(1);
    });
    expect(updateNotificationsData.mock.calls[0]?.[0]).toMatchObject(validNotification);
    expect(refreshNotifications).not.toHaveBeenCalled();
    expect(hoisted.localScheduleMock.mock.calls[0]?.[0]).toMatchObject({
      notifications: [
        {
          title: "Wallet update",
          body: "Wallet balance changed",
          channelId: "invest-pro-default",
          smallIcon: "push_notification_icon",
        },
      ],
    });
    expect(hoisted.localCheckPermissionsMock).toHaveBeenCalledOnce();
    expect(
      hoisted.localScheduleMock.mock.calls[0]?.[0].notifications[0],
    ).toMatchObject({
      isExactNotification: false,
    });
    expect(
      hoisted.localScheduleMock.mock.calls[0]?.[0].notifications[0],
    ).not.toHaveProperty("schedule");
  });

  it("skips Android foreground display when local permission is revoked after registration", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await bridge.requestNativePushPermissionConsent();
    hoisted.localCheckPermissionsMock.mockResolvedValue({ display: "denied" });

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-revoked",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localCheckPermissionsMock).toHaveBeenCalledOnce();
    });
    expect(hoisted.localScheduleMock).not.toHaveBeenCalled();
    expect(hoisted.localRequestPermissionsMock).not.toHaveBeenCalled();
  });

  it("allows a same-account metadata refresh while foreground display permission is pending", async () => {
    const { bridge, runtimeConfig, session } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await bridge.requestNativePushPermissionConsent();
    let resolveLocalPermission:
      | ((value: { display: "granted" }) => void)
      | undefined;
    hoisted.localCheckPermissionsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLocalPermission = resolve;
        }),
    );

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-same-account-refresh",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localCheckPermissionsMock).toHaveBeenCalledOnce();
    });

    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-1",
      identity: {
        id: "user-1",
        traits: {
          email: "refreshed@example.test",
        },
      },
    } as never);
    resolveLocalPermission?.({ display: "granted" });

    await vi.waitFor(() => {
      expect(hoisted.localScheduleMock).toHaveBeenCalledOnce();
    });
  });

  it("invalidates a pending direct-consent display across a same-tick session reset and re-entry", async () => {
    const { bridge, runtimeConfig, session } =
      await importBridgeWithFreshConfig({
        install: false,
      });
    setUserApiUrl(runtimeConfig);
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
    await bridge.requestNativePushPermissionConsent();
    let resolveLocalPermission:
      | ((value: { display: "granted" }) => void)
      | undefined;
    hoisted.localCheckPermissionsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLocalPermission = resolve;
        }),
    );

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-direct-reset-stale",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localCheckPermissionsMock).toHaveBeenCalledOnce();
    });

    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);
    await bridge.requestNativePushPermissionConsent();
    resolveLocalPermission?.({ display: "granted" });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hoisted.localScheduleMock).not.toHaveBeenCalled();

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-direct-reset-fresh",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localScheduleMock).toHaveBeenCalledOnce();
    });
  });

  it("keeps direct-consent foreground display bound to its concrete session owner", async () => {
    const { bridge, pinia, runtimeConfig } =
      await importBridgeWithFreshConfig({
        install: false,
      });
    setUserApiUrl(runtimeConfig);
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
    await bridge.requestNativePushPermissionConsent();
    let resolveLocalPermission:
      | ((value: { display: "granted" }) => void)
      | undefined;
    hoisted.localCheckPermissionsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLocalPermission = resolve;
        }),
    );

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-direct-owner",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localCheckPermissionsMock).toHaveBeenCalledOnce();
    });

    pinia.setActivePinia(pinia.createPinia());
    resolveLocalPermission?.({ display: "granted" });

    await vi.waitFor(() => {
      expect(hoisted.localScheduleMock).toHaveBeenCalledOnce();
    });
  });

  it("does not display a stale Android foreground event after logout and same-account reinstall", async () => {
    const { bridge, runtimeConfig, session } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await bridge.requestNativePushPermissionConsent();
    const staleNotificationReceived =
      hoisted.listeners.notificationReceived?.[0];
    let resolveLocalPermission:
      | ((value: { display: "granted" }) => void)
      | undefined;
    hoisted.localCheckPermissionsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLocalPermission = resolve;
        }),
    );

    staleNotificationReceived?.({
      notification: {
        id: "foreground-stale",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localCheckPermissionsMock).toHaveBeenCalledOnce();
    });

    await bridge.cleanupNativePushBridgeOnLogout();
    session.useSessionStore().resetAll();
    bridge.uninstallNativePushBridge();
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);

    await vi.waitFor(() => {
      expect(hoisted.addListenerMock).toHaveBeenCalledTimes(6);
    });

    resolveLocalPermission?.({ display: "granted" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hoisted.localScheduleMock).not.toHaveBeenCalled();

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-fresh",
        title: "Wallet update",
        body: "Wallet balance changed",
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localScheduleMock).toHaveBeenCalledOnce();
    });
  });

  it("waits for token deletion before a replacement session reacquires a token", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    const token = createDeferred<{ token: string }>();
    const deletion = createDeferred<void>();
    hoisted.getTokenMock.mockImplementationOnce(() => token.promise);
    hoisted.deleteTokenMock.mockImplementationOnce(() => deletion.promise);

    const oldRegistration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.getTokenMock).toHaveBeenCalledOnce();
    });

    const cleanup = bridge.cleanupNativePushBridgeOnLogout();
    expect(hoisted.deleteTokenMock).not.toHaveBeenCalled();
    expect(hoisted.getTokenMock).toHaveBeenCalledOnce();
    token.resolve({ token: "native-token-1" });

    await vi.waitFor(() => {
      expect(hoisted.deleteTokenMock).toHaveBeenCalledOnce();
    });
    await expect(oldRegistration).resolves.toBe("not-eligible");

    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);

    expect(hoisted.getTokenMock).toHaveBeenCalledOnce();
    expect(hoisted.subscribeDeviceMock).not.toHaveBeenCalled();

    deletion.resolve();
    await cleanup;
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    });
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
  });

  it("allows a replacement session to subscribe while a stale SDK call remains pending", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    const subscription = createDeferred<void>();
    hoisted.subscribeDeviceMock.mockImplementationOnce(() => subscription.promise);

    const oldRegistration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledOnce();
    });

    const cleanup = bridge.cleanupNativePushBridgeOnLogout();
    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);

    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });
    subscription.resolve();

    await expect(oldRegistration).resolves.toBe("not-eligible");
    await cleanup;
    expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
  });

  it("keeps same-Pinia reentry suppressed during a deferred identity reset", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    await bridge.requestNativePushPermissionConsent();
    const resetTarget = createDeferred<void>();
    const lifecycle = await import("../../lifecycle/domainLifecycle.ts");
    const { resetDataForIdentityChange } = await import("../../resetAllData.ts");
    const unregisterResetTarget = lifecycle.registerFullResetTarget(
      "native-push-deferred-reset",
      () => resetTarget.promise,
    );

    const reset = resetDataForIdentityChange();
    bridge.uninstallNativePushBridge();
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "not-eligible",
    );

    resetTarget.resolve();
    await reset;
    unregisterResetTarget();

    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-2",
        traits: {},
      },
    } as never);

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
  });

  it("allows same-session reattachment after an inactive transition while uninstalled", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    await bridge.requestNativePushPermissionConsent();

    await bridge.cleanupNativePushBridgeOnLogout();
    bridge.uninstallNativePushBridge();
    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-1",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);

    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });

    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });
  });

  it("keeps auth observers detached from the owner scope until uninstall", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig({
      install: false,
    });
    const { effectScope } = await import("vue");
    const ownerScope = effectScope();
    ownerScope.run(() => {
      bridge.installNativePushBridge({
        subscribeDevice: hoisted.subscribeDeviceMock,
      });
    });
    await bridge.requestNativePushPermissionConsent();

    let cleanup!: Promise<void>;
    ownerScope.run(() => {
      cleanup = bridge.cleanupNativePushBridgeOnLogout();
    });
    await cleanup;
    bridge.uninstallNativePushBridge();
    ownerScope.stop();

    const sessionStore = session.useSessionStore();
    sessionStore.resetAll();
    sessionStore.updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-1",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);

    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });
    await vi.waitFor(() => {
      expect(hoisted.subscribeDeviceMock).toHaveBeenCalledTimes(2);
    });
  });

  it("retries an owned listener removal before installing a replacement set", async () => {
    const { bridge, session } = await importBridgeWithFreshConfig();
    await bridge.requestNativePushPermissionConsent();
    const tokenListenerRemove = hoisted.listenerRemoveMocks[1];
    tokenListenerRemove.mockRejectedValueOnce(new Error("remove failed"));

    await bridge.cleanupNativePushBridgeOnLogout();
    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-2",
        traits: {},
      },
    } as never);

    await expect(bridge.requestNativePushPermissionConsent()).resolves.toBe(
      "registered",
    );
    expect(tokenListenerRemove).toHaveBeenCalledTimes(2);
  });

  it("routes a current Firebase tap while the listener batch is still attaching", async () => {
    const { bridge, runtimeAdapters } = await importBridgeWithFreshConfig();
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    const localListener = createDeferred<{ remove: () => Promise<void> }>();
    hoisted.localAddListenerMock.mockImplementationOnce(() => localListener.promise);

    const registration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.listeners.notificationActionPerformed).toHaveLength(1);
    });

    hoisted.listeners.notificationActionPerformed?.[0]?.({
      notification: {
        id: "attaching-tap-1",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });
    expect(window.location.assign).toHaveBeenCalledWith(
      "/dashboard/profile/55/wallet",
    );

    localListener.resolve({ remove: vi.fn(async () => undefined) });
    await expect(registration).resolves.toBe("registered");
  });

  it("routes a current local tap while its listener is attaching", async () => {
    const { bridge, runtimeAdapters } = await importBridgeWithFreshConfig();
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    const localListener = createDeferred<{ remove: () => Promise<void> }>();
    hoisted.localAddListenerMock.mockImplementationOnce(
      (_eventName, callback) => {
        callback({
          actionId: "tap",
          notification: {
            id: 1,
            extra: {
              firebaseMessagingNotification: {
                data: {
                  notification: JSON.stringify(validNotification),
                },
              },
            },
          },
        });
        return localListener.promise;
      },
    );

    const registration = bridge.requestNativePushPermissionConsent();

    await vi.waitFor(() => {
      expect(window.location.assign).toHaveBeenCalledWith(
        "/dashboard/profile/55/wallet",
      );
    });

    localListener.resolve({ remove: vi.fn(async () => undefined) });
    await expect(registration).resolves.toBe("registered");
  });

  it("does not process foreground pushes before the messaging listener batch commits", async () => {
    const { bridge, runtimeAdapters } = await importBridgeWithFreshConfig();
    const updateNotificationsData = vi.fn();
    const refreshNotifications = vi.fn();
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData,
        refreshNotifications,
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    const finalLocalListener = createDeferred<{
      remove: () => Promise<void>;
    }>();
    hoisted.localAddListenerMock.mockImplementationOnce(
      () => finalLocalListener.promise,
    );

    const registration = bridge.requestNativePushPermissionConsent();
    await vi.waitFor(() => {
      expect(hoisted.listeners.notificationReceived).toHaveLength(1);
    });

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "uncommitted-foreground",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });
    expect(updateNotificationsData).not.toHaveBeenCalled();
    expect(refreshNotifications).not.toHaveBeenCalled();
    expect(hoisted.localScheduleMock).not.toHaveBeenCalled();

    finalLocalListener.reject(new Error("final listener failed"));
    await expect(registration).resolves.toBe("setup-failed");
    expect(updateNotificationsData).not.toHaveBeenCalled();
    expect(refreshNotifications).not.toHaveBeenCalled();
    expect(hoisted.localScheduleMock).not.toHaveBeenCalled();
  });

  it("refreshes notifications and schedules safe fallback text for partial foreground payloads", async () => {
    const { bridge, runtimeAdapters, runtimeConfig } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    const updateNotificationsData = vi.fn();
    const refreshNotifications = vi.fn();
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData,
        refreshNotifications,
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-partial",
        data: {
          id: "partial-only",
        },
      },
    });

    await vi.waitFor(() => {
      expect(refreshNotifications).toHaveBeenCalledTimes(1);
      expect(hoisted.localScheduleMock).toHaveBeenCalledTimes(1);
    });
    expect(updateNotificationsData).not.toHaveBeenCalled();
    expect(hoisted.localScheduleMock.mock.calls[0]?.[0]).toMatchObject({
      notifications: [
        {
          title: "Test update",
          body: "Open Test to view the latest update.",
          channelId: "invest-pro-default",
        },
      ],
    });
  });

  it("updates iOS foreground in-app state without Android local display", async () => {
    const { bridge, runtimeAdapters, runtimeConfig } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    hoisted.getPlatformMock.mockReturnValue("ios");
    const updateNotificationsData = vi.fn();
    const refreshNotifications = vi.fn();
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData,
        refreshNotifications,
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "ios-foreground-1",
        title: "Wallet update",
        body: "Wallet balance changed",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });

    await vi.waitFor(() => {
      expect(updateNotificationsData).toHaveBeenCalledTimes(1);
    });
    expect(refreshNotifications).not.toHaveBeenCalled();
    expect(hoisted.localScheduleMock).not.toHaveBeenCalled();
  });

  it.each([
    ["9101", "/dashboard/notifications?notification_id=9101"],
    ["1&redirect=/wallet", "/dashboard/notifications"],
    ["9007199254740993", "/dashboard/notifications"],
  ])("routes Firebase notification ID %s through the inbox", async (id, expected) => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await bridge.requestNativePushPermissionConsent();
    hoisted.listeners.notificationActionPerformed?.[0]?.({
      notification: { id: "firebase-message", data: { notification_id: id } },
    });
    expect(window.location.assign).toHaveBeenCalledWith(expected);
  });

  it.each([
    ["a record that names a screen", {}, () => "/dashboard/profile/55/wallet", "9101", "/dashboard/profile/55/wallet"],
    ["a malformed object ID", { object_id: "0123" }, () => "/dashboard/profile/55/wallet", "9101", "/dashboard/notifications?notification_id=9101"],
    ["conflicting object IDs", { object_id: 457 }, () => "/dashboard/profile/55/wallet", "9101", "/dashboard/notifications?notification_id=9101"],
    ["conflicting object IDs without a lookup ID", { object_id: 457 }, () => "/dashboard/profile/55/wallet", undefined, "/dashboard/notifications"],
    ["a record that names no screen", {}, () => "/dashboard/notifications", "9101", "/dashboard/notifications?notification_id=9101"],
    ["a record that names no screen and a bad lookup ID", {}, () => "/dashboard/notifications", "09101", "/dashboard/notifications"],
    ["a formatter failure", {}, () => { throw new Error("bad record"); }, "9101", "/dashboard/notifications?notification_id=9101"],
  ])("opens the right page on a tap with %s", async (_, data, formatNotificationHref, lookupId, expected) => {
    const { bridge, runtimeAdapters, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref,
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.notificationActionPerformed?.[0]?.({
      notification: {
        id: "tap-1",
        data: {
          notification: JSON.stringify({ ...validNotification, data: { ...validNotification.data, ...data } }),
          ...(lookupId ? { notification_id: lookupId } : {}),
        },
      },
    });

    expect(window.location.assign).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it("routes notification taps through the configured dashboard destination", async () => {
    const { bridge, runtimeAdapters, runtimeConfig } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.notificationActionPerformed?.[0]?.({
      notification: {
        id: "tap-1",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });

    expect(window.location.assign).toHaveBeenCalledWith(
      "/dashboard/profile/55/wallet",
    );
  });

  it.each([
    [{ notification: JSON.stringify(validNotification) }, "/dashboard/profile/55/wallet"],
    [{ notification_id: "9101" }, "/dashboard/notifications?notification_id=9101"],
  ] as const)("routes Android foreground local-notification taps to %s", async (data, expected) => {
    const { bridge, runtimeAdapters, runtimeConfig } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.notificationReceived?.[0]?.({
      notification: {
        id: "foreground-local-tap",
        title: "Wallet update",
        body: "Wallet balance changed",
        data,
      },
    });

    await vi.waitFor(() => {
      expect(hoisted.localScheduleMock).toHaveBeenCalledTimes(1);
    });

    hoisted.listeners.localNotificationActionPerformed?.[0]?.({
      actionId: "tap",
      notification:
        hoisted.localScheduleMock.mock.calls[0]?.[0].notifications[0],
    });

    expect(window.location.assign).toHaveBeenCalledWith(expected);
  });

  it("routes Android foreground local-notification taps to notifications fallback when embedded payload is missing", async () => {
    const { bridge, runtimeAdapters, runtimeConfig } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();

    hoisted.listeners.localNotificationActionPerformed?.[0]?.({
      actionId: "tap",
      notification: {
        id: 1,
        title: "Global Torque update",
        body: "Open Global Torque.",
      },
    });

    expect(window.location.assign).toHaveBeenCalledWith(
      "/dashboard/notifications",
    );
  });

  it("keeps retired notification taps inert after listener reinstall", async () => {
    const { bridge, runtimeAdapters, runtimeConfig, session } =
      await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    runtimeAdapters.configureInvestRuntimeAdapters({
      notifications: {
        updateNotificationsData: vi.fn(),
        refreshNotifications: vi.fn(),
        formatNotificationHref: () => "/dashboard/profile/55/wallet",
        fallbackHref: () => "/dashboard/notifications",
      },
    });
    await bridge.requestNativePushPermissionConsent();
    const retiredFirebaseTap =
      hoisted.listeners.notificationActionPerformed?.[0];
    const retiredLocalTap =
      hoisted.listeners.localNotificationActionPerformed?.[0];
    session.useSessionStore().resetAll();

    retiredFirebaseTap?.({
      notification: {
        id: "cold-start-tap-1",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });

    expect(window.location.assign).not.toHaveBeenCalled();

    session.useSessionStore().updateSession({
      active: true,
      expires_at: "2026-12-31T00:00:00.000Z",
      id: "session-2",
      identity: {
        id: "user-1",
        traits: {},
      },
    } as never);
    bridge.uninstallNativePushBridge();
    await new Promise((resolve) => setTimeout(resolve, 0));
    bridge.installNativePushBridge({
      subscribeDevice: hoisted.subscribeDeviceMock,
    });

    await vi.waitFor(() => {
      expect(hoisted.addListenerMock).toHaveBeenCalledTimes(6);
    });
    expect(window.location.assign).not.toHaveBeenCalled();

    retiredFirebaseTap?.({
      notification: {
        id: "retired-tap-1",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });
    retiredLocalTap?.({
      actionId: "tap",
      notification: {
        id: 1,
        extra: {
          firebaseMessagingNotification: {
            data: {
              notification: JSON.stringify(validNotification),
            },
          },
        },
      },
    });
    expect(window.location.assign).not.toHaveBeenCalled();

    hoisted.listeners.notificationActionPerformed?.[0]?.({
      notification: {
        id: "current-tap-1",
        data: {
          notification: JSON.stringify(validNotification),
        },
      },
    });

    expect(window.location.assign).toHaveBeenCalledWith(
      "/dashboard/profile/55/wallet",
    );
  });

  it("deletes the Firebase Messaging token and removes listeners on logout cleanup", async () => {
    const { bridge, runtimeConfig } = await importBridgeWithFreshConfig();
    setUserApiUrl(runtimeConfig);
    await bridge.requestNativePushPermissionConsent();

    await bridge.cleanupNativePushBridgeOnLogout();

    expect(hoisted.deleteTokenMock).toHaveBeenCalledTimes(1);
    expect(hoisted.listenerRemoveMocks.length).toBeGreaterThanOrEqual(4);
    expect(
      hoisted.listenerRemoveMocks.map((remove) => remove.mock.calls.length),
    ).toEqual(hoisted.listenerRemoveMocks.map(() => 1));
  });
});
