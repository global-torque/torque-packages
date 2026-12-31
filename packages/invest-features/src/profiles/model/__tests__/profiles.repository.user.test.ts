import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { watch } from 'vue';
import { useRepositoryProfiles } from '../profiles.repository.ts';

const apiClient = vi.hoisted(() => ({
  get: vi.fn(),
  options: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@global-torque/invest-data/service/dataClientConfig', () => ({
  createInvestDataApiClient: () => apiClient,
}));

const response = (imageLinkId: number) => ({
  data: {
    id: 123,
    first_name: 'Demo',
    last_name: 'User',
    image_link_id: imageLinkId,
    profiles: [],
  },
  headers: new Headers(),
});

describe('profiles repository user refresh', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiClient.get.mockReset();
  });

  const pendingRead = () => {
    let finish!: (value: ReturnType<typeof response>) => void;
    apiClient.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    return (imageLinkId: number) => finish(response(imageLinkId));
  };

  it('shares one request between plain reads that start before any user is loaded', async () => {
    let finish!: (value: ReturnType<typeof response>) => void;
    apiClient.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const repository = useRepositoryProfiles();

    const fromGuard = repository.getUser();
    const fromStore = repository.getUser();
    finish(response(42));

    await expect(fromGuard).resolves.toMatchObject({ image_link_id: 42 });
    await expect(fromStore).resolves.toMatchObject({ image_link_id: 42 });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it('starts a new request after a shared first read fails', async () => {
    apiClient.get
      .mockRejectedValueOnce(new Error('Service Unavailable'))
      .mockResolvedValueOnce(response(42));
    const repository = useRepositoryProfiles();

    await Promise.all([
      expect(repository.getUser()).rejects.toThrow('Service Unavailable'),
      expect(repository.getUser()).rejects.toThrow('Service Unavailable'),
    ]);

    await expect(repository.getUser()).resolves.toMatchObject({ image_link_id: 42 });
    expect(apiClient.get).toHaveBeenCalledTimes(2);
  });

  it('gives a watcher of a failed shared read a new request', async () => {
    apiClient.get.mockRejectedValueOnce(new Error('Service Unavailable')).mockResolvedValueOnce(response(2));
    const repository = useRepositoryProfiles();
    let retry: Promise<{ image_link_id?: number | string | null }> | undefined;
    const stop = watch(() => repository.getUserState.error, (error) => { if (error) retry = repository.getUser(); }, { flush: 'sync' });

    await expect(repository.getUser()).rejects.toThrow('Service Unavailable');

    expect(retry).toBeDefined();
    await expect(retry).resolves.toMatchObject({ image_link_id: 2 });
    stop();
    expect(repository.getUserState.data?.image_link_id).toBe(2);
    expect(repository.getUserState.loading).toBe(false);
  });

  it('fetches again for every read once a user is loaded, so a read after a change is fresh', async () => {
    apiClient.get.mockResolvedValueOnce(response(42)).mockResolvedValueOnce(response(43)).mockResolvedValueOnce(response(44));
    const repository = useRepositoryProfiles();
    await repository.getUser();

    const first = repository.getUser();
    const second = repository.getUser();
    await Promise.all([first, second]);

    expect(apiClient.get).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['setUser', (r: ReturnType<typeof useRepositoryProfiles>) => r.setUser({} as never)],
    ['updateUserData', (r: ReturnType<typeof useRepositoryProfiles>) => r.updateUserData({})],
    ['setProfileById', (r: ReturnType<typeof useRepositoryProfiles>) => r.setProfileById({} as never, 'individual', 1)],
    ['setProfile', (r: ReturnType<typeof useRepositoryProfiles>) => r.setProfile({} as never, 'individual')],
  ])('does not answer a read after %s with a read that started before it', async (_, change) => {
    const finishOld = pendingRead();
    apiClient.get.mockResolvedValueOnce(response(2));
    apiClient.patch.mockResolvedValue({ data: {} });
    apiClient.post.mockResolvedValue({ data: {} });
    const repository = useRepositoryProfiles();

    const old = repository.getUser();
    await change(repository);
    const fresh = repository.getUser();
    finishOld(1);

    await expect(fresh).resolves.toMatchObject({ image_link_id: 2 });
    await expect(old).resolves.toMatchObject({ image_link_id: 2 });

    expect(repository.getUserState.data?.image_link_id).toBe(2);
  });

  it('answers a watcher of a finished write with a new read', async () => {
    const finishOld = pendingRead();
    apiClient.get.mockResolvedValueOnce(response(2));
    apiClient.patch.mockResolvedValue({ data: { phone: '1' } });
    const repository = useRepositoryProfiles();
    void repository.getUser();
    let seen: Promise<{ image_link_id?: number | string | null }> | undefined;
    const stop = watch(() => repository.setUserState.data, () => { seen = repository.getUser(); }, { flush: 'sync' });

    await repository.setUser({} as never);
    finishOld(1);

    expect(seen).toBeDefined();
    await expect(seen).resolves.toMatchObject({ image_link_id: 2 });
    stop();
  });

  it('does not join an older read after a write fails, because the server may have applied it', async () => {
    const finishOld = pendingRead();
    apiClient.get.mockResolvedValueOnce(response(2));
    apiClient.patch.mockRejectedValue(new Error('Gateway Timeout'));
    const repository = useRepositoryProfiles();
    void repository.getUser();

    await expect(repository.setUser({} as never)).rejects.toThrow('Gateway Timeout');
    const fresh = repository.getUser();
    finishOld(1);

    await expect(fresh).resolves.toMatchObject({ image_link_id: 2 });
  });

  it('keeps the shared read of the next session when a write from the previous one ends', async () => {
    let finishWrite!: (value: unknown) => void;
    let finishRead!: (value: ReturnType<typeof response>) => void;
    apiClient.patch.mockReturnValueOnce(new Promise(resolve => { finishWrite = resolve; }));
    apiClient.get.mockReturnValueOnce(new Promise(resolve => { finishRead = resolve; }));
    const repository = useRepositoryProfiles();

    const write = repository.setUser({} as never).catch(() => undefined);
    repository.resetAll();
    const first = repository.getUser();
    finishWrite({ data: {} });
    await write;
    const second = repository.getUser();
    finishRead(response(7));

    await expect(first).resolves.toMatchObject({ image_link_id: 7 });
    await expect(second).resolves.toMatchObject({ image_link_id: 7 });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it('does not hand a read started before a reset to the next session', async () => {
    const finishOld = pendingRead();
    apiClient.get.mockResolvedValueOnce(response(77));
    const repository = useRepositoryProfiles();

    const old = repository.getUser();
    repository.resetAll();

    await expect(repository.getUser()).resolves.toMatchObject({ image_link_id: 77 });
    expect(apiClient.get).toHaveBeenCalledTimes(2);
    finishOld(42);
    await old;
  });

  it('bypasses browser and offline caches for authoritative refreshes', async () => {
    apiClient.get.mockResolvedValue(response(77));
    const repository = useRepositoryProfiles();
    await repository.getUser({ authoritative: true, preserveDataOnError: true });

    expect(apiClient.get).toHaveBeenCalledWith('/auth/user', expect.objectContaining({
      cache: 'no-store',
      offlineFallback: false,
      retry: 0,
      timeoutMs: expect.any(Number),
    }));
    expect(repository.getUserState.data?.image_link_id).toBe(77);
    expect(repository.getUserState.loading).toBe(false);
  });

  // A plain read can answer from the offline cache, so it cannot confirm a change.
  it('runs reads one at a time and gives an authoritative read its own answer', async () => {
    const finish = [pendingRead(), pendingRead(), pendingRead()];
    const repository = useRepositoryProfiles();
    const plain = repository.getUser();
    const refresh = repository.getUser({ background: true, preserveDataOnError: true });
    const authoritative = repository.getUser({ authoritative: true });
    const sameRefresh = repository.getUser({ preserveDataOnError: true, background: true });
    expect(apiClient.get).toHaveBeenCalledTimes(1);

    finish[0](42);
    await expect(plain).resolves.toMatchObject({ image_link_id: 42 });
    await vi.waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(2));
    finish[1](88);
    await expect(refresh).resolves.toMatchObject({ image_link_id: 88 });
    await expect(sameRefresh).resolves.toMatchObject({ image_link_id: 88 });
    await vi.waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(3));
    finish[2](90);
    await expect(authoritative).resolves.toMatchObject({ image_link_id: 90 });

    expect(repository.getUserState.data?.image_link_id).toBe(90);
    expect(apiClient.get).toHaveBeenCalledTimes(3);
  });

  it('starts the waiting read after the running one fails', async () => {
    apiClient.get.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(response(88));
    const repository = useRepositoryProfiles();
    const failed = expect(repository.getUser()).rejects.toThrow('503');

    await expect(repository.getUser({ authoritative: true })).resolves.toMatchObject({ image_link_id: 88 });
    await failed;
    expect(repository.getUserState.error).toBeNull();
    expect(repository.getUserState.loading).toBe(false);
  });

  it('sends nothing for the reads of a session that ended, also after a write', async () => {
    const finish = pendingRead();
    const repository = useRepositoryProfiles();
    const running = repository.getUser();
    const waiting = expect(repository.getUser({ authoritative: true })).rejects.toThrow();
    apiClient.patch.mockResolvedValue({ data: {} });
    await repository.setUser({} as never);
    repository.resetAll();
    finish(42);

    await running;
    await waiting;
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(repository.getUserState.data).toBeUndefined();
  });

  it('gives a watcher of the first loading state the running read', async () => {
    apiClient.get.mockResolvedValueOnce(response(42));
    const repository = useRepositoryProfiles();
    let inner: Promise<{ image_link_id?: number | string | null }> | undefined;
    const stop = watch(() => repository.getUserState.loading, (loading) => {
      if (loading) inner = repository.getUser();
    }, { flush: 'sync' });

    await expect(repository.getUser()).resolves.toMatchObject({ image_link_id: 42 });
    await expect(inner).resolves.toMatchObject({ image_link_id: 42 });
    stop();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(repository.getUserState.loading).toBe(false);
  }, 1000);

  it.each(['answers', 'fails'])('reads again when a write ends during a read, and the new read %s', async (result) => {
    let finishOld!: () => void;
    apiClient.get.mockImplementationOnce(() => new Promise((resolve) => { finishOld = () => resolve(response(42)); }));
    if (result === 'answers') apiClient.get.mockResolvedValueOnce(response(88));
    else apiClient.get.mockRejectedValueOnce(new Error('503'));
    apiClient.patch.mockResolvedValue({ data: {}, headers: new Headers() });
    const repository = useRepositoryProfiles();
    const request = repository.getUser();
    await repository.setUser({} as never);
    finishOld();

    if (result === 'answers') await expect(request).resolves.toMatchObject({ image_link_id: 88 });
    else await expect(request).rejects.toThrow('503');
    expect(repository.getUserState.loading).toBe(false);
  });

  it('refreshes an existing user in the background without replacing visible page content with loading UI', async () => {
    apiClient.get.mockResolvedValueOnce(response(42));
    const repository = useRepositoryProfiles();
    await repository.getUser();
    let finish!: (value: ReturnType<typeof response>) => void;
    apiClient.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));

    const refresh = repository.getUser({
      authoritative: true,
      background: true,
      preserveDataOnError: true,
    });

    expect(repository.getUserState.loading).toBe(false);
    expect(repository.getUserState.data?.image_link_id).toBe(42);
    finish(response(88));
    await refresh;
    expect(repository.getUserState.data?.image_link_id).toBe(88);
    expect(repository.getUserState.loading).toBe(false);
  });

  it('still shows initial loading when a background read has no existing user', async () => {
    let finish!: (value: ReturnType<typeof response>) => void;
    apiClient.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const repository = useRepositoryProfiles();
    const refresh = repository.getUser({ background: true });

    expect(repository.getUserState.loading).toBe(true);
    finish(response(42));
    await refresh;
    expect(repository.getUserState.loading).toBe(false);
  });

  it('preserves the visible user when an authoritative refresh fails', async () => {
    apiClient.get.mockResolvedValueOnce(response(42));
    const repository = useRepositoryProfiles();
    await repository.getUser();
    apiClient.get.mockRejectedValueOnce(new Error('refresh failed'));

    await expect(repository.getUser({ authoritative: true, preserveDataOnError: true }))
      .rejects.toThrow('refresh failed');
    expect(repository.getUserState.data?.image_link_id).toBe(42);
    expect(repository.getUserState.loading).toBe(false);
  });

  it.each(['resolve', 'reject'])('ignores a previous account response that %ss after account reset', async (result) => {
    apiClient.get.mockResolvedValueOnce(response(42));
    const repository = useRepositoryProfiles();
    await repository.getUser();
    let finish!: () => void;
    apiClient.get.mockImplementationOnce(() => new Promise((resolve, reject) => {
      finish = () => result === 'resolve' ? resolve(response(77)) : reject(new Error('old account failure'));
    }));
    const previousRequest = repository.getUser().catch(() => undefined);
    repository.resetAll();
    expect(repository.getUserState.data).toBeUndefined();
    apiClient.get.mockResolvedValueOnce({ ...response(88), data: { ...response(88).data, id: 456, first_name: 'Current' } });
    await repository.getUser();
    finish();
    // The caller from before the reset must not get the user of the next session.
    expect((await previousRequest)?.id).toBe(result === 'resolve' ? 123 : undefined);
    expect(repository.getUserState.data?.fullName).toBe('Current User');
    expect(repository.getUserState.data?.id).toBe(456);
    expect(repository.getUserState.error).toBeNull();
    expect(repository.getUserState.loading).toBe(false);
  });
});
