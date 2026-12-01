import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  configureInvestRuntimeAdapters,
  resetInvestRuntimeAdaptersForTests,
} from '../adapters.ts';
import {
  clearDomainLifecycleHandlersForTests,
  registerFullResetTarget,
  registerProfileResetTarget,
} from '../lifecycle/domainLifecycle.ts';

const sessionResetAll = vi.fn();
const clearPrivatePwaData = vi.fn();
const cleanupNativePush = vi.fn();
const sessionStore = {
  resetAll: sessionResetAll,
};
const cookies = {
  getAll: vi.fn(),
  remove: vi.fn(),
};

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve;
    reject = nextReject;
  });

  return { promise, reject, resolve };
}

vi.mock('../session/store/useSession.ts', () => ({
  cookiesOptions: () => ({ path: '/', secure: true, sameSite: 'lax' }),
  useSessionStore: () => sessionStore,
}));

vi.mock('@vueuse/integrations/useCookies', () => ({
  useCookies: () => cookies,
}));

vi.mock('../pwa/pwaOfflineStore.ts', () => ({
  clearPrivatePwaData,
}));

vi.mock('../nativePush/nativePushBridge.ts', () => ({
  cleanupNativePushBridgeOnLogout: cleanupNativePush,
}));

const {
  resetAllData,
  resetAllProfileData,
  resetDataForIdentityChange,
} = await import('../resetAllData.ts');

describe('resetAllData', () => {
  const resetSelectedProfile = vi.fn();
  const resetAccountData = vi.fn();
  const resetProfileData = vi.fn();
  const resetProfileRepositories = vi.fn();
  const resetFullRepositories = vi.fn();
  const authResetAll = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    cookies.getAll.mockReturnValue({ session: 'browser-session' });
    resetInvestRuntimeAdaptersForTests();
    clearDomainLifecycleHandlersForTests();
    configureInvestRuntimeAdapters({
      auth: {
        getSession: async () => null,
        resetAll: authResetAll,
      },
      profiles: {
        init: vi.fn(),
        getUserProfiles: () => [],
        getSelectedUserProfileId: () => 0,
        setSelectedUserProfileById: vi.fn(),
        resetSelectedProfile,
        resetAccountData,
        resetProfileData,
        loadUserProfiles: vi.fn(),
      },
      repositories: {
        resetProfileRepositories,
        resetFullRepositories,
      },
    });
  });

  afterEach(() => {
    resetInvestRuntimeAdaptersForTests();
    clearDomainLifecycleHandlersForTests();
  });

  it('resets profile-scoped runtime data and registered profile targets', () => {
    const profileTarget = vi.fn();
    registerProfileResetTarget('test-profile', profileTarget);

    resetAllProfileData();

    expect(resetProfileData).toHaveBeenCalledTimes(1);
    expect(resetAccountData).not.toHaveBeenCalled();
    expect(profileTarget).toHaveBeenCalledTimes(1);
    expect(resetProfileRepositories).toHaveBeenCalledTimes(1);
    expect(clearPrivatePwaData).toHaveBeenCalledTimes(1);
  });

  it('cleans native push, session, adapters, full targets, and private PWA data on full reset', async () => {
    const fullTarget = vi.fn();
    registerFullResetTarget('test-full', fullTarget);

    await resetAllData();

    expect(cleanupNativePush).toHaveBeenCalledTimes(1);
    expect(cookies.remove).toHaveBeenCalledWith(
      'session',
      expect.objectContaining({ secure: true }),
    );
    expect(sessionResetAll).toHaveBeenCalledTimes(1);
    expect(resetSelectedProfile).toHaveBeenCalledTimes(1);
    expect(resetAccountData).toHaveBeenCalledTimes(1);
    expect(sessionResetAll.mock.invocationCallOrder[0]).toBeLessThan(resetAccountData.mock.invocationCallOrder[0]);
    expect(resetAccountData.mock.invocationCallOrder[0]).toBeLessThan(fullTarget.mock.invocationCallOrder[0]);
    expect(authResetAll).toHaveBeenCalledTimes(1);
    expect(fullTarget).toHaveBeenCalledTimes(1);
    expect(resetProfileRepositories).toHaveBeenCalledTimes(1);
    expect(resetFullRepositories).toHaveBeenCalledTimes(1);
    expect(clearPrivatePwaData).toHaveBeenCalledTimes(1);
  });

  it('does not delay a full reset for pending native push cleanup', async () => {
    const cleanup = createDeferred<void>();
    const fullTarget = vi.fn();
    cleanupNativePush.mockReturnValueOnce(cleanup.promise);
    registerFullResetTarget('test-full', fullTarget);

    await resetAllData();

    expect(sessionResetAll).toHaveBeenCalledTimes(1);
    expect(fullTarget).toHaveBeenCalledTimes(1);
    cleanup.resolve();
    await cleanup.promise;
  });

  it('clears previous-identity data without clearing the replacement session', async () => {
    const fullTarget = vi.fn();
    registerFullResetTarget('test-full', fullTarget);

    await resetDataForIdentityChange();

    expect(cleanupNativePush).toHaveBeenCalledTimes(1);
    expect(sessionResetAll).not.toHaveBeenCalled();
    expect(resetSelectedProfile).toHaveBeenCalledTimes(1);
    expect(resetAccountData).toHaveBeenCalledTimes(1);
    expect(authResetAll).toHaveBeenCalledTimes(1);
    expect(fullTarget).toHaveBeenCalledTimes(1);
    expect(resetProfileData).toHaveBeenCalledTimes(1);
    expect(resetProfileRepositories).toHaveBeenCalledTimes(1);
    expect(resetFullRepositories).toHaveBeenCalledTimes(1);
    expect(clearPrivatePwaData).toHaveBeenCalledTimes(1);
  });

  it('does not fail either reset path when detached native push cleanup rejects', async () => {
    cleanupNativePush
      .mockRejectedValueOnce(new Error('native cleanup failed'))
      .mockRejectedValueOnce(new Error('native cleanup failed'));

    await expect(resetAllData()).resolves.toBeUndefined();
    await expect(resetDataForIdentityChange()).resolves.toBeUndefined();

    expect(sessionResetAll).toHaveBeenCalledTimes(1);
    expect(resetSelectedProfile).toHaveBeenCalledTimes(2);
    expect(resetAccountData).toHaveBeenCalledTimes(2);
  });
});
