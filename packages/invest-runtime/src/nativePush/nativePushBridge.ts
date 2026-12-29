import type { PluginListenerHandle } from "@capacitor/core";
import type {
  FirebaseMessagingPlugin,
  Notification as FirebaseNotification,
  NotificationActionPerformedEvent,
} from "@capacitor-firebase/messaging";
import type {
  ActionPerformed as LocalNotificationActionPerformed,
  LocalNotificationsPlugin,
} from "@capacitor/local-notifications";
import {
  effectScope,
  readonly,
  ref,
  watch,
  type EffectScope,
  type Ref,
  type WatchStopHandle,
} from "vue";
import { storeToRefs } from "pinia";
import { getInvestRuntimeAdapters } from "../adapters.ts";
import { getInvestRuntimeConfig } from "../config.ts";
import { useSessionStore } from "../session/store/useSession.ts";
import { reportError } from "../error/errorReporting.ts";
import { useGlobalAlert } from '../globalAlert/useGlobalAlert';
import {
  clearNativePushTokenSyncState,
  createNativePushTokenSyncKey,
  getForegroundPushHandling,
  getNativePushPlatform,
  markNativePushTokenSynced,
  NATIVE_PUSH_DEFAULT_CHANNEL_ID,
  NATIVE_PUSH_NOTIFICATIONS_FALLBACK_PATH,
  parseNativePushNotificationPayload,
  persistCurrentNativePushToken,
  persistExplainerDecision,
  persistNativePushTokenRefresh,
  persistPermissionDecision,
  readExplainerDecision,
  readPermissionDecision,
  resolveNativePushDestination,
  shouldSubscribeNativePushToken,
  type NativePushExplainerDecision,
  type NativePushPlatform,
  type NativePushPayloadParseResult,
} from "./nativePushCore.ts";

type NativePushModules = {
  FirebaseMessaging: FirebaseMessagingPlugin;
  LocalNotifications?: LocalNotificationsPlugin;
  platform: NativePushPlatform;
};

type NativePushRegistrationMode = "silent" | "user-consent";

export type NativePushRegistrationResult =
  | "registered"
  | "already-in-flight"
  | "not-eligible"
  | "not-authenticated"
  | "no-storage"
  | "explainer-not-accepted"
  | "permission-not-granted"
  | "not-configured"
  | "setup-failed"
  | "subscription-failed";

export type NativePushEnrollmentState = {
  readonly available: boolean;
  readonly consent: NativePushExplainerDecision | null;
  readonly permission: "unknown" | "granted" | "not-granted";
  readonly phase:
    | "idle"
    | "registering"
    | "subscribing"
    | "subscribed"
    | "setup-failed"
    | "subscription-failed";
};

type NativePushTokenSyncResult = "acknowledged" | "cached" | "stale";

type NativePushEnrollmentStateRef = Readonly<Ref<NativePushEnrollmentState>>;

type NativePushWindow = Window & {
  InvestNativePush?: {
    requestPermission: () => Promise<NativePushRegistrationResult>;
    shouldShowPermissionButton: () => Promise<boolean>;
  };
};

export type NativePushBridgeOptions = {
  subscribeDevice?: (token: string) => Promise<void>;
};

export type AndroidNativePushBridgeOptions = NativePushBridgeOptions;

type NativePushSessionStore = ReturnType<typeof useSessionStore>;

type NativePushAuthOwner = {
  enrollmentState: Ref<NativePushEnrollmentState>;
  generation: number;
  readonlyEnrollmentState: NativePushEnrollmentStateRef;
  sessionStore: NativePushSessionStore;
  tokenObservationReceipt: NativePushTokenObservationReceipt | null;
};

type NativePushAuthSnapshot = {
  active: boolean;
  identityId: string;
  session: object | null;
  sessionId: string;
};

type NativePushRegistrationLifetime = {
  authEpoch: number;
  owner: NativePushAuthOwner;
  snapshot: NativePushAuthSnapshot;
};

type NativePushTokenObservationReceipt = {
  lifetime: NativePushRegistrationLifetime;
  platform: NativePushPlatform;
  token: string;
};

type NativePushCleanupSuppression = {
  scope: EffectScope;
  snapshot: NativePushAuthSnapshot;
};

type ForegroundPushReceipt = {
  listenerGeneration: number;
  registeredUserId: string;
  lifetime: NativePushRegistrationLifetime;
};

const REQUEST_NATIVE_PUSH_PERMISSION_EVENT =
  "invest:native-push:request-permission";
export const NATIVE_PUSH_AUTH_SUCCESS_EVENT = "invest:native-push:auth-success";
const ANDROID_NOTIFICATION_IMPORTANCE_HIGH = 4 as const;
const ANDROID_NOTIFICATION_VISIBILITY_PUBLIC = 1 as const;

function createNativePushEnrollmentState(
  available: boolean,
): NativePushEnrollmentState {
  return {
    available,
    consent: null,
    permission: "unknown",
    phase: "idle",
  };
}

let nativePushBridgeOptions: NativePushBridgeOptions = {};
let isBridgeInstalled = false;
let stopSessionWatch: WatchStopHandle | null = null;
let stopNativePushAuthWatch: WatchStopHandle | null = null;
let nativePushAuthScope: EffectScope | null = null;
let nativePushAuthOwner: NativePushAuthOwner | null = null;
let nativePushAuthOwnerGeneration = 0;
let nativePushAuthEpoch = 0;
const nativePushAuthRevision = ref(0);
let nativePushEffectiveAuthenticatedId = "";
const nativePushCleanupSuppressions = new WeakMap<
  NativePushSessionStore,
  NativePushCleanupSuppression
>();
let listenerHandles: PluginListenerHandle[] = [];
let listenerLifetime: NativePushRegistrationLifetime | null = null;
let appStateListenerHandle: PluginListenerHandle | null = null;
let appStateListenerLifetime: NativePushRegistrationLifetime | null = null;
let listenerInstallPromise: Promise<boolean> | null = null;
let appStateListenerInstallPromise: Promise<boolean> | null = null;
let messagingListenerRetirementPromise: Promise<void> | null = null;
let appStateListenerRetirementPromise: Promise<void> | null = null;
let registeredUserId = "";
let registeredPlatform: NativePushPlatform | null = null;
let nativePushListenerGeneration = 0;
let isWindowEntrypointInstalled = false;
const tokenSyncRequests = new Map<string, Promise<NativePushTokenSyncResult>>();
let pendingFcmTokenRequest: Promise<string> | null = null;
let nativePushTokenRetirement: Promise<void> | null = null;
let nativePushTokenSyncRequiresFreshWrite = false;
let ownsNativePushToken = false;
let nativePushTokenLifetime: NativePushRegistrationLifetime | null = null;
const nativePushRegistrationRequests = new Map<NativePushAuthOwner, {
  lifetime: NativePushRegistrationLifetime;
  mode: NativePushRegistrationMode;
  request: Promise<NativePushRegistrationResult>;
}>();
let openNativePushPermissionRequest: {
  lifetime: NativePushRegistrationLifetime;
  request: Promise<Awaited<
    ReturnType<FirebaseMessagingPlugin["requestPermissions"]>
  >>;
} | null = null;

function hasNativePushSubscriptionCallback() {
  return typeof nativePushBridgeOptions.subscribeDevice === "function";
}

function isNativePushBridgeConfigured() {
  return isBridgeInstalled && hasNativePushSubscriptionCallback();
}

function updateNativePushEnrollmentState(
  owner: NativePushAuthOwner,
  update: Partial<NativePushEnrollmentState>,
) {
  if (!isCurrentNativePushAuthOwner(owner)) {
    return;
  }

  owner.enrollmentState.value = {
    ...owner.enrollmentState.value,
    ...update,
  };
}

function updateNativePushEnrollmentStateForLifetime(
  lifetime: NativePushRegistrationLifetime,
  update: Partial<NativePushEnrollmentState>,
) {
  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return;
  }

  updateNativePushEnrollmentState(lifetime.owner, update);
}

function resetNativePushEnrollmentState(
  owner: NativePushAuthOwner,
  available = isNativePushBridgeConfigured(),
) {
  owner.tokenObservationReceipt = null;
  updateNativePushEnrollmentState(
    owner,
    createNativePushEnrollmentState(available),
  );
}

export function useNativePushEnrollmentState(): NativePushEnrollmentStateRef {
  const owner = nativePushAuthOwner;

  if (typeof window === "undefined" || !owner) {
    return readonly(
      ref(createNativePushEnrollmentState(false)),
    ) as NativePushEnrollmentStateRef;
  }

  return owner.readonlyEnrollmentState;
}

function updateCurrentNativePushEnrollmentConsent(
  consent: NativePushExplainerDecision,
) {
  const owner = nativePushAuthOwner;
  const lifetime = owner
    ? captureNativePushRegistrationLifetime(owner)
    : null;

  if (!lifetime) {
    return;
  }

  updateNativePushEnrollmentStateForLifetime(lifetime, {
    consent,
    phase: "idle",
  });
}

function getBrowserStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getNotificationsFallbackHref() {
  const notifications = getInvestRuntimeAdapters().notifications;

  return resolveNativePushDestination(
    notifications?.fallbackHref() ?? "",
    NATIVE_PUSH_NOTIFICATIONS_FALLBACK_PATH,
  );
}

function parseRecordCandidate(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    try {
      const parsedValue = JSON.parse(value);
      return parseRecordCandidate(parsedValue);
    } catch {
      return null;
    }
  }

  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

async function loadNativePushModules(): Promise<NativePushModules | null> {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const [{ Capacitor }, { FirebaseMessaging }] = await Promise.all([
      import("@capacitor/core"),
      import("@capacitor-firebase/messaging"),
    ]);

    const platform = getNativePushPlatform({
      isNativePlatform: Capacitor.isNativePlatform(),
      platform: Capacitor.getPlatform(),
      isMessagingPluginAvailable:
        Capacitor.isPluginAvailable("FirebaseMessaging"),
    });

    if (!platform) {
      return null;
    }

    let LocalNotifications: LocalNotificationsPlugin | undefined;

    if (
      platform === "android" &&
      Capacitor.isPluginAvailable("LocalNotifications")
    ) {
      try {
        ({ LocalNotifications } =
          await import("@capacitor/local-notifications"));
      } catch {
        LocalNotifications = undefined;
      }
    }

    return {
      FirebaseMessaging,
      LocalNotifications,
      platform,
    };
  } catch {
    return null;
  }
}

async function subscribeFcmTokenWithPwaSession(token: string) {
  const subscribeDevice = nativePushBridgeOptions.subscribeDevice;

  if (!isNativePushBridgeConfigured() || !subscribeDevice) {
    throw new Error("Native push device subscription is not configured.");
  }
  await subscribeDevice(token);
}

async function syncNativePushToken(
  receipt: NativePushTokenObservationReceipt,
  lifetime: NativePushRegistrationLifetime,
  platform: NativePushPlatform,
): Promise<NativePushTokenSyncResult> {
  const storage = getBrowserStorage();
  const userId = lifetime.snapshot.identityId;
  const token = receipt.token;

  if (
    !storage
    || !userId
    || !token
    || !isCurrentNativePushRegistrationLifetime(lifetime)
    || !isCurrentNativePushTokenObservation(receipt)
    || registeredUserId !== userId
    || registeredPlatform !== platform
  ) {
    return "stale";
  }

  await waitForNativePushTokenRetirement();

  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
    || !isCurrentNativePushTokenObservation(receipt)
    || registeredUserId !== userId
    || registeredPlatform !== platform
  ) {
    return "stale";
  }

  if (
    !nativePushTokenSyncRequiresFreshWrite
    && !shouldSubscribeNativePushToken(storage, userId, platform, token)
  ) {
    return "cached";
  }

  const syncKey = [
    lifetime.owner.generation,
    lifetime.authEpoch,
    createNativePushTokenSyncKey(userId, platform, token),
  ].join(":");
  const existingRequest = tokenSyncRequests.get(syncKey);

  if (existingRequest) {
    return existingRequest;
  }

  const syncRequest = subscribeFcmTokenWithPwaSession(token)
    .then(() => {
      const isCurrentLifetime =
        isCurrentNativePushRegistrationLifetime(lifetime)
        && registeredUserId === userId
        && registeredPlatform === platform;

      if (isCurrentLifetime) {
        markNativePushTokenSynced(storage, userId, platform, token);

        if (isCurrentNativePushTokenObservation(receipt)) {
          nativePushTokenSyncRequiresFreshWrite = false;
        }

        return "acknowledged" as const;
      }

      return "stale" as const;
    })
    .finally(() => {
      if (tokenSyncRequests.get(syncKey) === syncRequest) {
        tokenSyncRequests.delete(syncKey);
      }
    });

  tokenSyncRequests.set(syncKey, syncRequest);
  return syncRequest;
}

function showNativePushSetupError(message: string) {
  try {
    const globalAlert = useGlobalAlert();
    globalAlert.show({
      variant: "error",
      title: "Push notifications unavailable",
      message,
    });
  } catch {
    // Error reporting already records the failure; the alert store may be unavailable in tests.
  }
}

function reportNativePushSetupError(error: unknown, fallbackMessage: string) {
  reportError(error, fallbackMessage, { source: "nativePush", silent: true });
  showNativePushSetupError(
    `${fallbackMessage}. Please check the Firebase configuration and try enabling notifications again.`,
  );
}

async function createDefaultChannel(
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
) {
  if (nativeModules.platform !== "android") {
    return isCurrentNativePushRegistrationLifetime(lifetime);
  }

  const channel = {
    id: NATIVE_PUSH_DEFAULT_CHANNEL_ID,
    name: getInvestRuntimeConfig().brand.title,
    description: "Account, offering, wallet, and platform updates",
    importance: ANDROID_NOTIFICATION_IMPORTANCE_HIGH,
    visibility: ANDROID_NOTIFICATION_VISIBILITY_PUBLIC,
  };

  try {
    await nativeModules.FirebaseMessaging.createChannel(channel);
  } catch {
    // Channel creation is Android-only and recoverable.
  }

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return false;
  }

  try {
    await nativeModules.LocalNotifications?.createChannel(channel);
  } catch {
    // Local notification foreground display can still attempt scheduling on the default channel.
  }

  return isCurrentNativePushRegistrationLifetime(lifetime);
}

function getNativePushAuthSnapshot(
  sessionStore: NativePushSessionStore,
): NativePushAuthSnapshot {
  const session = sessionStore.userSession;
  const identityId = session?.identity?.id || session?.id || "";
  const sessionId = session?.id || "";
  const active = Boolean(
    sessionStore.isSessionHydrated
    && sessionStore.userLoggedIn
    && identityId,
  );

  return {
    active,
    identityId: active ? identityId : "",
    session: sessionId ? null : (session as object | undefined) ?? null,
    sessionId,
  };
}

function isSameNativePushAuthSnapshot(
  previous: NativePushAuthSnapshot,
  next: NativePushAuthSnapshot,
) {
  if (
    previous.active !== next.active
    || previous.identityId !== next.identityId
    || previous.sessionId !== next.sessionId
  ) {
    return false;
  }

  return Boolean(next.sessionId) || previous.session === next.session;
}

function isNativePushAuthBoundary(
  previous: NativePushAuthSnapshot,
  next: NativePushAuthSnapshot,
) {
  if (!previous.active && !next.active) {
    return false;
  }

  return !isSameNativePushAuthSnapshot(previous, next);
}

function clearNativePushCleanupSuppression(
  sessionStore: NativePushSessionStore,
  suppression?: NativePushCleanupSuppression,
) {
  const currentSuppression =
    nativePushCleanupSuppressions.get(sessionStore);

  if (
    !currentSuppression
    || (suppression && currentSuppression !== suppression)
  ) {
    return;
  }

  nativePushCleanupSuppressions.delete(sessionStore);
  currentSuppression.scope.stop();
}

function armNativePushCleanupSuppression(
  sessionStore: NativePushSessionStore,
  snapshot: NativePushAuthSnapshot,
) {
  clearNativePushCleanupSuppression(sessionStore);

  const scope = effectScope(true);
  const suppression: NativePushCleanupSuppression = {
    scope,
    snapshot,
  };
  scope.run(() => {
    watch(
      () => getNativePushAuthSnapshot(sessionStore),
      (nextSnapshot) => {
        if (isNativePushAuthBoundary(snapshot, nextSnapshot)) {
          clearNativePushCleanupSuppression(sessionStore, suppression);
        }
      },
      { flush: "sync" },
    );
  });
  nativePushCleanupSuppressions.set(sessionStore, suppression);
}

function getNativePushCleanupSuppression(
  sessionStore: NativePushSessionStore,
  snapshot: NativePushAuthSnapshot,
) {
  const suppression = nativePushCleanupSuppressions.get(sessionStore);

  if (
    suppression
    && isNativePushAuthBoundary(suppression.snapshot, snapshot)
  ) {
    clearNativePushCleanupSuppression(sessionStore, suppression);
    return null;
  }

  return suppression;
}

function isCurrentNativePushAuthOwner(owner: NativePushAuthOwner): boolean {
  return (
    nativePushAuthOwner === owner &&
    owner.generation === nativePushAuthOwnerGeneration
  );
}

function advanceNativePushAuthEpoch() {
  nativePushAuthEpoch += 1;
  nativePushAuthRevision.value += 1;
}

function stopNativePushAuthObserver() {
  const owner = nativePushAuthOwner;

  if (owner) {
    resetNativePushEnrollmentState(owner, false);
  }

  stopNativePushAuthWatch?.();
  stopNativePushAuthWatch = null;
  nativePushAuthScope?.stop();
  nativePushAuthScope = null;
  nativePushAuthOwner = null;
  nativePushAuthOwnerGeneration += 1;
  advanceNativePushAuthEpoch();
  nativePushEffectiveAuthenticatedId = "";
}

function bindNativePushAuthObserver(
  sessionStore: NativePushSessionStore,
): NativePushAuthOwner {
  if (
    nativePushAuthOwner?.sessionStore === sessionStore
    && stopNativePushAuthWatch
  ) {
    return nativePushAuthOwner;
  }

  stopNativePushAuthObserver();
  const enrollmentState = ref<NativePushEnrollmentState>(
    createNativePushEnrollmentState(isNativePushBridgeConfigured()),
  );
  const owner: NativePushAuthOwner = {
    enrollmentState,
    generation: ++nativePushAuthOwnerGeneration,
    readonlyEnrollmentState: readonly(
      enrollmentState,
    ) as NativePushEnrollmentStateRef,
    sessionStore,
    tokenObservationReceipt: null,
  };
  nativePushAuthOwner = owner;
  let observedSnapshot = getNativePushAuthSnapshot(sessionStore);
  getNativePushCleanupSuppression(sessionStore, observedSnapshot);

  nativePushEffectiveAuthenticatedId = observedSnapshot.identityId;
  nativePushAuthScope = effectScope(true);
  stopNativePushAuthWatch = nativePushAuthScope.run(() =>
    watch(
      () => getNativePushAuthSnapshot(sessionStore),
      (nextSnapshot) => {
        if (
          !isCurrentNativePushAuthOwner(owner)
          || !isNativePushAuthBoundary(observedSnapshot, nextSnapshot)
        ) {
          return;
        }

        observedSnapshot = nextSnapshot;
        nativePushEffectiveAuthenticatedId = nextSnapshot.identityId;
        advanceNativePushAuthEpoch();
        resetNativePushEnrollmentState(owner);
      },
      { flush: "sync" },
    ),
  ) ?? null;

  return owner;
}

function getNativePushAuthOwnerAtEntry(): NativePushAuthOwner {
  return (
    nativePushAuthOwner
    ?? bindNativePushAuthObserver(useSessionStore())
  );
}

function getAuthenticatedUserId(owner: NativePushAuthOwner): string {
  return getNativePushAuthSnapshot(owner.sessionStore).identityId;
}

function captureNativePushRegistrationLifetime(
  owner: NativePushAuthOwner,
): NativePushRegistrationLifetime | null {
  const snapshot = getNativePushAuthSnapshot(owner.sessionStore);
  const cleanupSuppression = getNativePushCleanupSuppression(
    owner.sessionStore,
    snapshot,
  );

  if (
    !isCurrentNativePushAuthOwner(owner)
    || !snapshot.active
    || (
      cleanupSuppression
      && isSameNativePushAuthSnapshot(
        cleanupSuppression.snapshot,
        snapshot,
      )
    )
  ) {
    return null;
  }

  return {
    authEpoch: nativePushAuthEpoch,
    owner,
    snapshot,
  };
}

function isCurrentNativePushRegistrationLifetime(
  lifetime: NativePushRegistrationLifetime,
) {
  const snapshot = getNativePushAuthSnapshot(lifetime.owner.sessionStore);
  const cleanupSuppression = getNativePushCleanupSuppression(
    lifetime.owner.sessionStore,
    snapshot,
  );

  return (
    isCurrentNativePushAuthOwner(lifetime.owner)
    && lifetime.authEpoch === nativePushAuthEpoch
    && snapshot.active
    && isSameNativePushAuthSnapshot(lifetime.snapshot, snapshot)
    && (
      !cleanupSuppression
      || !isSameNativePushAuthSnapshot(
        cleanupSuppression.snapshot,
        snapshot,
      )
    )
  );
}

function isCurrentNativePushListener(
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  return (
    isCurrentNativePushRegistrationLifetime(lifetime)
    && listenerGeneration === nativePushListenerGeneration
  );
}

function captureForegroundPushReceipt(
  listenerGeneration: number,
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
): ForegroundPushReceipt | undefined {
  if (
    nativeModules.platform !== "android"
    || !nativeModules.LocalNotifications
    || !isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
  ) {
    return undefined;
  }

  const userId = lifetime.snapshot.identityId;

  if (
    !userId
    || userId !== nativePushEffectiveAuthenticatedId
    || registeredPlatform !== "android"
    || registeredUserId !== userId
  ) {
    return undefined;
  }

  return {
    listenerGeneration,
    registeredUserId,
    lifetime,
  };
}

function isCurrentForegroundPushReceipt(receipt: ForegroundPushReceipt) {
  const userId = receipt.lifetime.snapshot.identityId;

  return (
    isCurrentCommittedNativePushListener(
      receipt.lifetime,
      receipt.listenerGeneration,
    )
    && receipt.registeredUserId === registeredUserId
    && registeredPlatform === "android"
    && userId === nativePushEffectiveAuthenticatedId
  );
}

function hashNotificationId(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }

  return Math.abs(hash || Date.now()) % 2147483647;
}

function createLocalNotificationId(notification: FirebaseNotification): number {
  return hashNotificationId(
    notification.id ??
      notification.tag ??
      notification.link ??
      JSON.stringify(notification.data ?? {}) ??
      String(Date.now()),
  );
}

function getSafeForegroundText(
  notification: FirebaseNotification,
  parseResult: NativePushPayloadParseResult,
) {
  return {
    title: notification.title?.trim() || `${getInvestRuntimeConfig().brand.title} update`,
    body:
      notification.body?.trim() ||
      (parseResult.ok ? parseResult.notification.content : "") ||
      `Open ${getInvestRuntimeConfig().brand.title} to view the latest update.`,
  };
}

async function showAndroidForegroundNotification(
  notification: FirebaseNotification,
  parseResult: NativePushPayloadParseResult,
  LocalNotifications?: LocalNotificationsPlugin,
  receipt?: ForegroundPushReceipt,
) {
  if (!LocalNotifications || !receipt || !isCurrentForegroundPushReceipt(receipt)) {
    return;
  }

  const { title, body } = getSafeForegroundText(notification, parseResult);

  try {
    const permissionStatus = await LocalNotifications.checkPermissions();

    if (
      permissionStatus.display !== "granted" ||
      !isCurrentForegroundPushReceipt(receipt)
    ) {
      return;
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: createLocalNotificationId(notification),
          title,
          body,
          largeBody: body,
          channelId: NATIVE_PUSH_DEFAULT_CHANNEL_ID,
          smallIcon: "push_notification_icon",
          iconColor: "#b99b62",
          autoCancel: true,
          isExactNotification: false,
          extra: {
            firebaseMessagingNotification: notification,
          },
        },
      ],
    });
  } catch (error) {
    if (isCurrentForegroundPushReceipt(receipt)) {
      reportError(error, "Failed to display foreground push notification", {
        source: "nativePush",
      });
    }
  }
}

async function handleForegroundPush(
  notification: FirebaseNotification,
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
  receipt?: ForegroundPushReceipt,
) {
  if (!isCurrentCommittedNativePushListener(lifetime, listenerGeneration)) {
    return;
  }

  const parseResult = parseNativePushNotificationPayload(notification);
  const notifications = getInvestRuntimeAdapters().notifications;

  if (
    getForegroundPushHandling(parseResult) === "hydrate" &&
    parseResult.ok &&
    notifications
  ) {
    try {
      notifications.updateNotificationsData(parseResult.notification);
    } catch (error) {
      if (isCurrentCommittedNativePushListener(lifetime, listenerGeneration)) {
        reportError(error, "Failed to update notifications from push", {
          source: "nativePush",
        });
      }
    }
  } else {
    try {
      await notifications?.refreshNotifications();
    } catch (error) {
      if (isCurrentCommittedNativePushListener(lifetime, listenerGeneration)) {
        reportError(error, "Failed to refresh notifications from push", {
          source: "nativePush",
        });
      }
    }
  }

  if (
    nativeModules.platform === "android"
    && isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
  ) {
    await showAndroidForegroundNotification(
      notification,
      parseResult,
      nativeModules.LocalNotifications,
      receipt,
    );
  }
}

function resolveTapDestination(notification: FirebaseNotification): string {
  const parseResult = parseNativePushNotificationPayload(notification);
  const fallback = getNotificationsFallbackHref();

  if (parseResult.ok) {
    try {
      const destination = resolveNativePushDestination(
        getInvestRuntimeAdapters().notifications?.formatNotificationHref(
          parseResult.notification,
        ) ?? "",
        fallback,
      );
      if (destination !== fallback) return destination;
    } catch {
      // The inbox lookup below can still find the record.
    }
  }

  // The payload names no screen, so the inbox looks the record up by its ID.
  const id = parseRecordCandidate(notification.data)?.notification_id;
  if (typeof id === "string" && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))) {
    return `${fallback}?notification_id=${id}`;
  }
  return fallback;
}

function routePushTapDestination(
  destination: string,
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  if (
    typeof window === "undefined"
    || !isCurrentNativePushRegistrationLifetime(lifetime)
    || listenerGeneration !== nativePushListenerGeneration
  ) {
    return;
  }

  window.location.assign(destination);
}

function handleFirebasePushTap(
  notification: FirebaseNotification,
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
    || listenerGeneration !== nativePushListenerGeneration
  ) {
    return;
  }

  routePushTapDestination(
    resolveTapDestination(notification),
    lifetime,
    listenerGeneration,
  );
}

function handlePushTap(
  action: NotificationActionPerformedEvent,
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  handleFirebasePushTap(action.notification, lifetime, listenerGeneration);
}

function getFirebaseNotificationFromLocalAction(
  action: LocalNotificationActionPerformed,
): FirebaseNotification | null {
  const extra = parseRecordCandidate(action.notification.extra);
  const firebaseNotification = extra
    ? parseRecordCandidate(extra.firebaseMessagingNotification)
    : null;

  return firebaseNotification as FirebaseNotification | null;
}

function handleLocalNotificationTap(
  action: LocalNotificationActionPerformed,
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
    || listenerGeneration !== nativePushListenerGeneration
  ) {
    return;
  }

  const notification = getFirebaseNotificationFromLocalAction(action);

  if (!notification) {
    routePushTapDestination(
      getNotificationsFallbackHref(),
      lifetime,
      listenerGeneration,
    );
    return;
  }

  handleFirebasePushTap(notification, lifetime, listenerGeneration);
}

function isSameNativePushRegistrationLifetime(
  first: NativePushRegistrationLifetime,
  second: NativePushRegistrationLifetime,
) {
  return (
    first.owner === second.owner
    && first.authEpoch === second.authEpoch
    && isSameNativePushAuthSnapshot(first.snapshot, second.snapshot)
  );
}

function captureNativePushTokenObservation(
  owner: NativePushAuthOwner,
  lifetime: NativePushRegistrationLifetime,
  platform: NativePushPlatform,
  token: string,
): NativePushTokenObservationReceipt | null {
  if (!token || !isCurrentNativePushRegistrationLifetime(lifetime)) {
    return null;
  }

  const currentReceipt = owner.tokenObservationReceipt;

  if (
    currentReceipt
    && currentReceipt.platform === platform
    && currentReceipt.token === token
    && isSameNativePushRegistrationLifetime(
      currentReceipt.lifetime,
      lifetime,
    )
  ) {
    return currentReceipt;
  }

  const receipt: NativePushTokenObservationReceipt = {
    lifetime,
    platform,
    token,
  };
  owner.tokenObservationReceipt = receipt;
  return receipt;
}

function isCurrentNativePushTokenObservation(
  receipt: NativePushTokenObservationReceipt,
) {
  return (
    receipt.lifetime.owner.tokenObservationReceipt === receipt
    && isCurrentNativePushRegistrationLifetime(receipt.lifetime)
  );
}

async function removeOwnedMessagingListeners() {
  const handles = [...listenerHandles];

  if (!handles.length) {
    return;
  }

  const results = await Promise.allSettled(
    handles.map((handle) => Promise.resolve().then(() => handle.remove())),
  );

  results.forEach((result, index) => {
    const handle = handles[index];

    if (result.status === "fulfilled") {
      listenerHandles = listenerHandles.filter(
        (candidate) => candidate !== handle,
      );
      return;
    }

    reportError(result.reason, "Failed to remove native push listener", {
      source: "nativePush",
    });
  });

  if (!listenerHandles.length) {
    listenerLifetime = null;
  }
}

async function removeOwnedAppResumeListener() {
  const handle = appStateListenerHandle;

  if (!handle) {
    return;
  }

  try {
    await handle.remove();

    if (appStateListenerHandle === handle) {
      appStateListenerHandle = null;
      appStateListenerLifetime = null;
    }
  } catch (error) {
    reportError(error, "Failed to remove native push resume listener", {
      source: "nativePush",
    });
  }
}

function invalidateNativePushListenerSet() {
  nativePushListenerGeneration += 1;
  listenerLifetime = null;
}

function retireNativePushMessagingListeners() {
  if (messagingListenerRetirementPromise) {
    return messagingListenerRetirementPromise;
  }

  const retirement = (async () => {
    await Promise.allSettled(
      [listenerInstallPromise].filter(Boolean) as Promise<boolean>[],
    );
    await removeOwnedMessagingListeners();
  })();

  messagingListenerRetirementPromise = retirement;
  void retirement.finally(() => {
    if (messagingListenerRetirementPromise === retirement) {
      messagingListenerRetirementPromise = null;
    }
  });
  return retirement;
}

function retireAppResumeListener() {
  if (appStateListenerRetirementPromise) {
    return appStateListenerRetirementPromise;
  }

  const retirement = (async () => {
    await Promise.allSettled(
      [appStateListenerInstallPromise].filter(Boolean) as Promise<boolean>[],
    );
    await removeOwnedAppResumeListener();
  })();

  appStateListenerRetirementPromise = retirement;
  void retirement.finally(() => {
    if (appStateListenerRetirementPromise === retirement) {
      appStateListenerRetirementPromise = null;
    }
  });
  return retirement;
}

async function handleNativePushTokenRefresh(
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  if (
    !isNativePushBridgeConfigured()
    || !isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
  ) {
    return;
  }

  await waitForNativePushTokenRetirement();

  if (
    !isNativePushBridgeConfigured()
    || !isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
  ) {
    return;
  }

  let receipt: NativePushTokenObservationReceipt | null = null;

  try {
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      phase: "registering",
    });
    ownsNativePushToken = true;
    nativePushTokenLifetime = lifetime;
    receipt = await getCurrentFcmToken(
      nativeModules.FirebaseMessaging,
      lifetime.owner,
      lifetime,
      nativeModules.platform,
    );
    if (!receipt) {
      return;
    }

    if (
      !isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
      || !isCurrentNativePushTokenObservation(receipt)
      || registeredUserId !== lifetime.snapshot.identityId
      || registeredPlatform !== nativeModules.platform
    ) {
      return;
    }

    const storage = getBrowserStorage();

    if (!storage) {
      throw new Error("Native push token refresh storage is unavailable.");
    }

    persistNativePushTokenRefresh(
      storage,
      lifetime.snapshot.identityId,
      nativeModules.platform,
      receipt.token,
    );
  } catch (error) {
    if (
      isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
      && (
        !receipt
        || isCurrentNativePushTokenObservation(receipt)
      )
    ) {
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        phase: "setup-failed",
      });
      reportError(error, "Failed to refresh native push token", {
        source: "nativePush",
      });
    }
    return;
  }

  try {
    if (
      !isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
      || !isCurrentNativePushTokenObservation(receipt)
    ) {
      return;
    }

    updateNativePushEnrollmentStateForLifetime(lifetime, {
      phase: "subscribing",
    });
    const syncResult = await syncNativePushToken(
      receipt,
      lifetime,
      nativeModules.platform,
    );

    if (
      (syncResult === "acknowledged" || syncResult === "cached")
      && isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
      && isCurrentNativePushTokenObservation(receipt)
    ) {
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        phase: "subscribed",
      });
    }
  } catch (error) {
    if (
      isCurrentCommittedNativePushListener(lifetime, listenerGeneration)
      && isCurrentNativePushTokenObservation(receipt)
    ) {
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        phase: "subscription-failed",
      });
      reportError(error, "Failed to subscribe refreshed push token", {
        source: "nativePush",
      });
    }
  }
}

async function installNativePushListeners(
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
) {
  if (!isNativePushBridgeConfigured()) {
    return false;
  }

  const listenerGeneration = ++nativePushListenerGeneration;

  const addListener = async (
    add: () => Promise<PluginListenerHandle>,
  ) => {
    if (
      !isNativePushBridgeConfigured()
      || !isCurrentNativePushRegistrationLifetime(lifetime)
      || listenerGeneration !== nativePushListenerGeneration
    ) {
      return false;
    }

    const handle = await add();
    listenerHandles.push(handle);

    if (
      !isNativePushBridgeConfigured()
      || !isCurrentNativePushRegistrationLifetime(lifetime)
      || listenerGeneration !== nativePushListenerGeneration
    ) {
      invalidateNativePushListenerSet();
      await removeOwnedMessagingListeners();
      return false;
    }

    return true;
  };

  try {
    if (
      !await addListener(
        () => nativeModules.FirebaseMessaging.addListener(
          "tokenReceived",
          () => {
            void handleNativePushTokenRefresh(
              nativeModules,
              lifetime,
              listenerGeneration,
            );
          },
        ),
      )
    ) {
      return false;
    }

    if (
      !await addListener(
        () => nativeModules.FirebaseMessaging.addListener(
          "notificationReceived",
          (event) => {
            if (
              !isNativePushBridgeConfigured()
              || !isCurrentNativePushRegistrationLifetime(lifetime)
              || listenerGeneration !== nativePushListenerGeneration
            ) {
              return;
            }

            const receipt = captureForegroundPushReceipt(
              listenerGeneration,
              nativeModules,
              lifetime,
            );
            void handleForegroundPush(
              event.notification,
              nativeModules,
              lifetime,
              listenerGeneration,
              receipt,
            );
          },
        ),
      )
    ) {
      return false;
    }

    if (
      !await addListener(
        () => nativeModules.FirebaseMessaging.addListener(
          "notificationActionPerformed",
          (action) => {
            handlePushTap(action, lifetime, listenerGeneration);
          },
        ),
      )
    ) {
      return false;
    }

    if (
      nativeModules.LocalNotifications
      && !await addListener(
        () => nativeModules.LocalNotifications!.addListener(
          "localNotificationActionPerformed",
          (action) => {
            handleLocalNotificationTap(
              action,
              lifetime,
              listenerGeneration,
            );
          },
        ),
      )
    ) {
      return false;
    }
  } catch (error) {
    invalidateNativePushListenerSet();
    await removeOwnedMessagingListeners();
    throw error;
  }

  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
    || listenerGeneration !== nativePushListenerGeneration
  ) {
    return false;
  }

  listenerLifetime = lifetime;
  return true;
}

async function ensureNativePushListeners(
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
) {
  if (
    !isNativePushBridgeConfigured()
    || !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return false;
  }

  while (listenerInstallPromise) {
    await Promise.allSettled([listenerInstallPromise]);

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return false;
    }
  }

  if (listenerHandles.length > 0) {
    if (
      listenerLifetime
      && isSameNativePushRegistrationLifetime(listenerLifetime, lifetime)
    ) {
      return true;
    }

    invalidateNativePushListenerSet();
    await retireNativePushMessagingListeners();

    if (listenerHandles.length > 0) {
      return false;
    }
  }

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return false;
  }

  const install = installNativePushListeners(nativeModules, lifetime);
  listenerInstallPromise = install;

  try {
    return await install;
  } finally {
    if (listenerInstallPromise === install) {
      listenerInstallPromise = null;
    }
  }
}

async function installAppResumeListener(
  lifetime: NativePushRegistrationLifetime,
) {
  if (
    !isNativePushBridgeConfigured()
    || !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return false;
  }

  try {
    const { App } = await import("@capacitor/app");

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return false;
    }

    const handle = await App.addListener(
      "appStateChange",
      ({ isActive }) => {
        if (
          !isActive
          || !isNativePushBridgeConfigured()
          || !isCurrentNativePushRegistrationLifetime(lifetime)
        ) {
          return;
        }

        void ensureNativePushRegistration(lifetime, "silent");
      },
    );
    appStateListenerHandle = handle;
    appStateListenerLifetime = lifetime;

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      await removeOwnedAppResumeListener();
      return false;
    }

    return true;
  } catch {
    // Resume rechecks are best effort; startup and auth-success checks still run.
    return true;
  }
}

async function ensureAppResumeListener(
  lifetime: NativePushRegistrationLifetime,
) {
  while (true) {
    if (
      !isNativePushBridgeConfigured()
      || !isCurrentNativePushRegistrationLifetime(lifetime)
    ) {
      return false;
    }

    if (appStateListenerInstallPromise) {
      await Promise.allSettled([appStateListenerInstallPromise]);
      continue;
    }

    if (appStateListenerHandle) {
      if (
        appStateListenerLifetime
        && isSameNativePushRegistrationLifetime(
          appStateListenerLifetime,
          lifetime,
        )
      ) {
        return true;
      }

      await retireAppResumeListener();

      if (appStateListenerHandle) {
        return false;
      }

      continue;
    }

    if (
      !isCurrentNativePushRegistrationLifetime(lifetime)
      || appStateListenerInstallPromise
      || appStateListenerHandle
    ) {
      continue;
    }

    const install = installAppResumeListener(lifetime);
    appStateListenerInstallPromise = install;

    try {
      return await install;
    } finally {
      if (appStateListenerInstallPromise === install) {
        appStateListenerInstallPromise = null;
      }
    }
  }
}

function getCurrentFcmToken(
  FirebaseMessaging: FirebaseMessagingPlugin,
  owner: NativePushAuthOwner,
  lifetime: NativePushRegistrationLifetime,
  platform: NativePushPlatform,
): Promise<NativePushTokenObservationReceipt | null> {
  let request = pendingFcmTokenRequest;

  if (!request) {
    request = FirebaseMessaging.getToken().then(({ token }) => {
      if (!token) {
        throw new Error("Firebase Messaging returned an empty FCM token.");
      }

      return token;
    });
    pendingFcmTokenRequest = request;
    void request.then(
      () => {
        if (pendingFcmTokenRequest === request) {
          pendingFcmTokenRequest = null;
        }
      },
      () => {
        if (pendingFcmTokenRequest === request) {
          pendingFcmTokenRequest = null;
        }
      },
    );
  }

  return request.then((token) =>
    captureNativePushTokenObservation(owner, lifetime, platform, token),
  );
}

function isCurrentCommittedNativePushListener(
  lifetime: NativePushRegistrationLifetime,
  listenerGeneration: number,
) {
  return (
    isCurrentNativePushRegistrationLifetime(lifetime)
    && Boolean(listenerLifetime)
    && listenerGeneration === nativePushListenerGeneration
    && isSameNativePushRegistrationLifetime(listenerLifetime!, lifetime)
  );
}

async function waitForNativePushTokenRetirement() {
  await nativePushTokenRetirement;
}

async function requestNativePushPermissions(
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
) {
  while (openNativePushPermissionRequest) {
    const pendingRequest = openNativePushPermissionRequest;

    if (isSameNativePushRegistrationLifetime(
      pendingRequest.lifetime,
      lifetime,
    )) {
      return pendingRequest.request;
    }

    await pendingRequest.request.catch(() => undefined);

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return null;
    }

    const permissionStatus =
      await nativeModules.FirebaseMessaging.checkPermissions();

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return null;
    }

    if (permissionStatus.receive === "granted") {
      return permissionStatus;
    }
  }

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return null;
  }

  const request = nativeModules.FirebaseMessaging.requestPermissions();
  openNativePushPermissionRequest = { lifetime, request };

  try {
    return await request;
  } finally {
    if (openNativePushPermissionRequest?.request === request) {
      openNativePushPermissionRequest = null;
    }
  }
}

async function resolveNativePushRegistrationPermission(
  nativeModules: NativePushModules,
  storage: Storage,
  lifetime: NativePushRegistrationLifetime,
  mode: NativePushRegistrationMode,
) {
  const storedPermissionDecision = readPermissionDecision(storage);
  let permissionStatus = await nativeModules.FirebaseMessaging.checkPermissions();

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return "stale" as const;
  }

  updateNativePushEnrollmentStateForLifetime(lifetime, {
    permission:
      permissionStatus.receive === "granted" ? "granted" : "not-granted",
  });

  if (
    storedPermissionDecision === "denied"
    && permissionStatus.receive !== "granted"
    && mode === "silent"
  ) {
    return "not-granted" as const;
  }

  if (permissionStatus.receive !== "granted") {
    if (mode === "silent") {
      return "not-granted" as const;
    }

    const requestedPermissionStatus = await requestNativePushPermissions(
      nativeModules,
      lifetime,
    );

    if (
      !requestedPermissionStatus
      || !isCurrentNativePushRegistrationLifetime(lifetime)
    ) {
      return "stale" as const;
    }

    permissionStatus = requestedPermissionStatus;
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      permission:
        permissionStatus.receive === "granted" ? "granted" : "not-granted",
    });
  }

  if (permissionStatus.receive !== "granted") {
    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return "stale" as const;
    }

    persistPermissionDecision(storage, "denied");
    return "not-granted" as const;
  }

  persistPermissionDecision(storage, "granted");
  return "granted" as const;
}

async function prepareNativePushRegistrationToken(
  nativeModules: NativePushModules,
  lifetime: NativePushRegistrationLifetime,
): Promise<NativePushTokenObservationReceipt | null> {
  if (
    !isNativePushBridgeConfigured()
    || !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return null;
  }

  registeredUserId = "";
  registeredPlatform = null;

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return null;
  }

  registeredUserId = lifetime.snapshot.identityId;
  registeredPlatform = nativeModules.platform;
  const channelReady = await createDefaultChannel(nativeModules, lifetime);

  if (!channelReady || !isCurrentNativePushRegistrationLifetime(lifetime)) {
    return null;
  }

  const listenersReady = await ensureNativePushListeners(
    nativeModules,
    lifetime,
  );

  if (!listenersReady || !isCurrentNativePushRegistrationLifetime(lifetime)) {
    return null;
  }

  await waitForNativePushTokenRetirement();

  if (
    !isNativePushBridgeConfigured()
    || !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return null;
  }

  if (
    ownsNativePushToken
    && (
      !nativePushTokenLifetime
      || !isSameNativePushRegistrationLifetime(
        nativePushTokenLifetime,
        lifetime,
      )
    )
  ) {
    await beginNativePushTokenRetirement();

    if (
      ownsNativePushToken
      || !isNativePushBridgeConfigured()
      || !isCurrentNativePushRegistrationLifetime(lifetime)
    ) {
      return null;
    }
  }

  ownsNativePushToken = true;
  nativePushTokenLifetime = lifetime;
  return getCurrentFcmToken(
    nativeModules.FirebaseMessaging,
    lifetime.owner,
    lifetime,
    nativeModules.platform,
  );
}

async function performNativePushRegistration(
  lifetime: NativePushRegistrationLifetime,
  mode: NativePushRegistrationMode,
): Promise<NativePushRegistrationResult> {
  const userId = lifetime.snapshot.identityId;
  const storage = getBrowserStorage();

  if (!isNativePushBridgeConfigured()) {
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      available: false,
      phase: "idle",
    });
    return "not-configured";
  }

  if (!userId) {
    return "not-authenticated";
  }

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return "not-eligible";
  }

  if (!storage) {
    return "no-storage";
  }

  try {
    const nativeModules = await loadNativePushModules();

    if (!nativeModules) {
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        available: false,
        phase: "idle",
      });
      return "not-eligible";
    }

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return "not-eligible";
    }

    void ensureAppResumeListener(lifetime);

    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return "not-eligible";
    }

    let explainerDecision = readExplainerDecision(storage);
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      available: true,
      consent: explainerDecision,
    });

    if (
      (!explainerDecision || explainerDecision === "deferred")
      && mode === "user-consent"
    ) {
      if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
        return "not-eligible";
      }
      explainerDecision = "accepted";
      persistExplainerDecision(storage, explainerDecision);
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        consent: explainerDecision,
      });
    }

    if (explainerDecision !== "accepted") {
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        consent: explainerDecision,
        phase: "idle",
      });
      return "explainer-not-accepted";
    }

    updateNativePushEnrollmentStateForLifetime(lifetime, {
      consent: explainerDecision,
      phase: "registering",
    });
    const permissionResult = await resolveNativePushRegistrationPermission(
      nativeModules,
      storage,
      lifetime,
      mode,
    );

    if (permissionResult === "stale") {
      return "not-eligible";
    }

    if (permissionResult === "not-granted") {
      updateNativePushEnrollmentStateForLifetime(lifetime, {
        phase: "idle",
      });
      return "permission-not-granted";
    }

    const receipt = await prepareNativePushRegistrationToken(
      nativeModules,
      lifetime,
    );

    if (!receipt) {
      if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
        return "not-eligible";
      }

      updateNativePushEnrollmentStateForLifetime(lifetime, {
        phase: "setup-failed",
      });
      return "setup-failed";
    }

    if (
      !isCurrentNativePushRegistrationLifetime(lifetime)
      || !isCurrentNativePushTokenObservation(receipt)
    ) {
      return "not-eligible";
    }

    const token = receipt.token;
    persistCurrentNativePushToken(
      storage,
      userId,
      nativeModules.platform,
      token,
    );

    try {
      if (
        !isCurrentNativePushRegistrationLifetime(lifetime)
        || !isCurrentNativePushTokenObservation(receipt)
      ) {
        return "not-eligible";
      }

      updateNativePushEnrollmentStateForLifetime(lifetime, {
        phase: "subscribing",
      });
      const syncResult = await syncNativePushToken(
        receipt,
        lifetime,
        nativeModules.platform,
      );

      if (
        !isCurrentNativePushRegistrationLifetime(lifetime)
        || !isCurrentNativePushTokenObservation(receipt)
      ) {
        return "not-eligible";
      }

      if (syncResult === "stale") {
        if (
          !isCurrentNativePushRegistrationLifetime(lifetime)
          || !isCurrentNativePushTokenObservation(receipt)
        ) {
          return "not-eligible";
        }

        updateNativePushEnrollmentStateForLifetime(lifetime, {
          phase: "setup-failed",
        });
        return "setup-failed";
      }
    } catch (error) {
      const isCurrentRegistration =
        isCurrentNativePushRegistrationLifetime(lifetime)
        && isCurrentNativePushTokenObservation(receipt);

      if (isCurrentRegistration) {
        updateNativePushEnrollmentStateForLifetime(lifetime, {
          phase: "subscription-failed",
        });
        reportError(
          error,
          "Failed to subscribe this device for push notifications",
          { source: "nativePush" },
        );
      }
      return isCurrentRegistration
        ? "subscription-failed"
        : "not-eligible";
    }

    if (
      !isCurrentNativePushRegistrationLifetime(lifetime)
      || !isCurrentNativePushTokenObservation(receipt)
    ) {
      return "not-eligible";
    }

    updateNativePushEnrollmentStateForLifetime(lifetime, {
      phase: "subscribed",
    });
    return "registered";
  } catch (error) {
    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return "not-eligible";
    }

    updateNativePushEnrollmentStateForLifetime(lifetime, {
      phase: "setup-failed",
    });
    reportNativePushSetupError(error, "Failed to enable push notifications");
    return "setup-failed";
  }
}

async function ensureNativePushRegistration(
  lifetime: NativePushRegistrationLifetime,
  mode: NativePushRegistrationMode,
): Promise<NativePushRegistrationResult> {
  if (!isNativePushBridgeConfigured()) {
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      available: false,
      phase: "idle",
    });
    return "not-configured";
  }

  const activeRequest = nativePushRegistrationRequests.get(lifetime.owner);

  if (activeRequest) {
    if (isSameNativePushRegistrationLifetime(
      activeRequest.lifetime,
      lifetime,
    )) {
      if (
        mode === "user-consent"
        && activeRequest.mode === "silent"
      ) {
        await activeRequest.request;

        if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
          return "not-eligible";
        }

        return ensureNativePushRegistration(lifetime, mode);
      }

      return "already-in-flight";
    }
  }

  if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
    return "not-eligible";
  }

  const request = performNativePushRegistration(lifetime, mode);
  nativePushRegistrationRequests.set(lifetime.owner, {
    lifetime,
    mode,
    request,
  });

  try {
    return await request;
  } finally {
    if (nativePushRegistrationRequests.get(lifetime.owner)?.request === request) {
      nativePushRegistrationRequests.delete(lifetime.owner);
    }
  }
}

export async function requestNativePushPermissionConsent(): Promise<NativePushRegistrationResult> {
  if (typeof window === "undefined") {
    return "not-eligible";
  }

  if (!isNativePushBridgeConfigured()) {
    return "not-configured";
  }

  const owner = getNativePushAuthOwnerAtEntry();
  const lifetime = captureNativePushRegistrationLifetime(owner);

  if (!lifetime) {
    return getAuthenticatedUserId(owner)
      ? "not-eligible"
      : "not-authenticated";
  }

  return ensureNativePushRegistration(lifetime, "user-consent");
}

export const requestAndroidNativePushPermissionConsent =
  requestNativePushPermissionConsent;

export async function shouldShowNativePushExplainer(): Promise<boolean> {
  if (
    typeof window === "undefined"
    || !isNativePushBridgeConfigured()
  ) {
    return false;
  }

  const owner = getNativePushAuthOwnerAtEntry();
  const lifetime = captureNativePushRegistrationLifetime(owner);

  if (!lifetime) {
    return false;
  }

  const storage = getBrowserStorage();
  const explainerDecision = storage ? readExplainerDecision(storage) : null;
  updateNativePushEnrollmentStateForLifetime(lifetime, {
    consent: explainerDecision,
  });

  if (
    !storage ||
    explainerDecision === "accepted" ||
    explainerDecision === "rejected"
  ) {
    return false;
  }

  const nativeModules = await loadNativePushModules();

  if (!nativeModules) {
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      available: false,
      phase: "idle",
    });
    return false;
  }

  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return false;
  }

  updateNativePushEnrollmentStateForLifetime(lifetime, {
    available: true,
  });

  let permissionStatus: Awaited<
    ReturnType<FirebaseMessagingPlugin["checkPermissions"]>
  >;

  try {
    permissionStatus = await nativeModules.FirebaseMessaging.checkPermissions();
  } catch (error) {
    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return false;
    }

    throw error;
  }

  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return false;
  }

  updateNativePushEnrollmentStateForLifetime(lifetime, {
    permission:
      permissionStatus.receive === "granted" ? "granted" : "not-granted",
  });
  return true;
}

export const shouldShowAndroidNativePushExplainer =
  shouldShowNativePushExplainer;

export function rejectNativePushExplainer() {
  const storage = getBrowserStorage();

  if (!storage) {
    return;
  }

  persistExplainerDecision(storage, "rejected");
  updateCurrentNativePushEnrollmentConsent("rejected");
}

export const rejectAndroidNativePushExplainer = rejectNativePushExplainer;

export function deferNativePushExplainer() {
  const storage = getBrowserStorage();

  if (!storage) {
    return;
  }

  persistExplainerDecision(storage, "deferred");
  updateCurrentNativePushEnrollmentConsent("deferred");
}

export async function shouldShowNativePushPermissionButton(): Promise<boolean> {
  if (
    typeof window === "undefined"
    || !isNativePushBridgeConfigured()
  ) {
    return false;
  }

  const owner = getNativePushAuthOwnerAtEntry();
  const lifetime = captureNativePushRegistrationLifetime(owner);

  if (!lifetime) {
    return false;
  }

  const nativeModules = await loadNativePushModules();

  if (!nativeModules) {
    updateNativePushEnrollmentStateForLifetime(lifetime, {
      available: false,
      phase: "idle",
    });
    return false;
  }

  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return false;
  }

  const storage = getBrowserStorage();
  const explainerDecision = storage ? readExplainerDecision(storage) : null;
  updateNativePushEnrollmentStateForLifetime(lifetime, {
    available: true,
    consent: explainerDecision,
  });

  if (explainerDecision === "rejected") {
    return false;
  }

  let permissionStatus: Awaited<
    ReturnType<FirebaseMessagingPlugin["checkPermissions"]>
  >;

  try {
    permissionStatus = await nativeModules.FirebaseMessaging.checkPermissions();
  } catch (error) {
    if (!isCurrentNativePushRegistrationLifetime(lifetime)) {
      return false;
    }

    throw error;
  }

  if (
    !isCurrentNativePushRegistrationLifetime(lifetime)
  ) {
    return false;
  }

  const permission =
    permissionStatus.receive === "granted" ? "granted" : "not-granted";
  updateNativePushEnrollmentStateForLifetime(lifetime, { permission });

  return (
    permission === "not-granted"
    || lifetime.owner.enrollmentState.value.phase !== "subscribed"
  );
}

export const shouldShowAndroidNativePushPermissionButton =
  shouldShowNativePushPermissionButton;

export function notifyNativePushAuthSuccess() {
  if (
    typeof window === "undefined"
    || !isNativePushBridgeConfigured()
  ) {
    return;
  }

  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent(NATIVE_PUSH_AUTH_SUCCESS_EVENT));
  }, 0);
}

export const notifyAndroidNativePushAuthSuccess = notifyNativePushAuthSuccess;

function handleNativePushPermissionEvent() {
  if (!isNativePushBridgeConfigured()) {
    return;
  }

  void requestNativePushPermissionConsent();
}

function installNativePushWindowEntrypoint() {
  if (
    isWindowEntrypointInstalled
    || typeof window === "undefined"
    || !isNativePushBridgeConfigured()
  ) {
    return;
  }

  isWindowEntrypointInstalled = true;

  (window as NativePushWindow).InvestNativePush = {
    requestPermission: requestNativePushPermissionConsent,
    shouldShowPermissionButton: shouldShowNativePushPermissionButton,
  };
  window.addEventListener(
    REQUEST_NATIVE_PUSH_PERMISSION_EVENT,
    handleNativePushPermissionEvent,
  );
}

export function installNativePushBridge(options: NativePushBridgeOptions = {}) {
  nativePushBridgeOptions = { ...nativePushBridgeOptions, ...options };

  if (
    isBridgeInstalled
    || typeof window === "undefined"
    || !hasNativePushSubscriptionCallback()
  ) {
    return;
  }

  isBridgeInstalled = true;
  installNativePushWindowEntrypoint();

  const sessionStore = useSessionStore();
  const owner = bindNativePushAuthObserver(sessionStore);
  const { isSessionHydrated, userLoggedIn, userSession } =
    storeToRefs(sessionStore);
  let deferredLifetime: NativePushRegistrationLifetime | null = null;

  stopSessionWatch = watch(
    [
      isSessionHydrated,
      userLoggedIn,
      () => userSession.value?.identity?.id || userSession.value?.id || "",
      () => userSession.value?.id || "",
      userSession,
      nativePushAuthRevision,
    ],
    () => {
      const lifetime = captureNativePushRegistrationLifetime(owner);

      if (
        lifetime
        && (
          !deferredLifetime
          || !isSameNativePushRegistrationLifetime(
            deferredLifetime,
            lifetime,
          )
        )
      ) {
        deferredLifetime = lifetime;
        void ensureNativePushRegistration(lifetime, "silent");
      } else if (!lifetime) {
        deferredLifetime = null;
      }

    },
    { immediate: true },
  );
}

export const installAndroidNativePushBridge = installNativePushBridge;

function clearNativePushTokenCache() {
  const storage = getBrowserStorage();

  if (!storage) {
    return;
  }

  try {
    clearNativePushTokenSyncState(storage);
    nativePushTokenSyncRequiresFreshWrite = false;
  } catch (error) {
    nativePushTokenSyncRequiresFreshWrite = true;
    reportError(error, "Failed to clear local push token state", {
      source: "nativePush",
    });
  }
}

function hasOwnedNativePushResources() {
  return (
    ownsNativePushToken
    || Boolean(registeredUserId)
    || registeredPlatform !== null
    || listenerHandles.length > 0
    || listenerInstallPromise !== null
    || appStateListenerHandle !== null
    || appStateListenerInstallPromise !== null
    || pendingFcmTokenRequest !== null
    || nativePushTokenRetirement !== null
  );
}

function beginNativePushTokenRetirement() {
  if (nativePushTokenRetirement) {
    return nativePushTokenRetirement;
  }

  let resolveRetirement!: () => void;
  const retirement = new Promise<void>((resolve) => {
    resolveRetirement = resolve;
  });
  nativePushTokenRetirement = retirement;
  const pendingTokenRequest = pendingFcmTokenRequest;

  void (async () => {
    await pendingTokenRequest?.catch(() => undefined);
    const nativeModules = await loadNativePushModules();

    if (!nativeModules) {
      return;
    }

    try {
      await nativeModules.FirebaseMessaging.deleteToken();
      ownsNativePushToken = false;
      nativePushTokenLifetime = null;
    } catch (error) {
      reportError(error, "Failed to clear local push registration", {
        source: "nativePush",
      });
    }
  })().finally(() => {
    resolveRetirement();
    if (nativePushTokenRetirement === retirement) {
      nativePushTokenRetirement = null;
    }
  });

  return retirement;
}

function cleanupNativePushBridge(armCleanupSuppression: boolean) {
  const owner = nativePushAuthOwner;
  const snapshot = owner
    ? getNativePushAuthSnapshot(owner.sessionStore)
    : null;
  const ownsResources = hasOwnedNativePushResources();
  const hasPendingRegistration = nativePushRegistrationRequests.size > 0;

  if (!owner && !ownsResources && !hasPendingRegistration) {
    if (armCleanupSuppression) {
      clearNativePushTokenCache();
    }
    return Promise.resolve();
  }

  invalidateNativePushListenerSet();
  advanceNativePushAuthEpoch();

  if (armCleanupSuppression && owner && snapshot?.active) {
    armNativePushCleanupSuppression(owner.sessionStore, snapshot);
  }
  if (owner) {
    resetNativePushEnrollmentState(owner);
  }

  registeredUserId = "";
  registeredPlatform = null;
  if (armCleanupSuppression || ownsResources) {
    clearNativePushTokenCache();
  }

  const retirements: Promise<unknown>[] = [];

  if (
    ownsNativePushToken
    || pendingFcmTokenRequest
    || nativePushTokenRetirement
  ) {
    retirements.push(beginNativePushTokenRetirement());
  }
  if (listenerHandles.length > 0 || listenerInstallPromise) {
    retirements.push(retireNativePushMessagingListeners());
  }
  if (appStateListenerHandle || appStateListenerInstallPromise) {
    retirements.push(retireAppResumeListener());
  }

  return Promise.allSettled(retirements).then(() => undefined);
}

export function cleanupNativePushBridgeOnLogout() {
  return cleanupNativePushBridge(true);
}

export const cleanupAndroidNativePushBridgeOnLogout =
  cleanupNativePushBridgeOnLogout;

export function uninstallNativePushBridge() {
  void cleanupNativePushBridge(false);
  stopSessionWatch?.();
  stopSessionWatch = null;
  stopNativePushAuthObserver();
  nativePushBridgeOptions = {};
  registeredUserId = "";
  registeredPlatform = null;
  if (typeof window !== "undefined" && isWindowEntrypointInstalled) {
    window.removeEventListener(
      REQUEST_NATIVE_PUSH_PERMISSION_EVENT,
      handleNativePushPermissionEvent,
    );
    delete (window as NativePushWindow).InvestNativePush;
  }
  isWindowEntrypointInstalled = false;
  isBridgeInstalled = false;
}

export const uninstallAndroidNativePushBridge = uninstallNativePushBridge;
