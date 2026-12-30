import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, ref } from 'vue';
import type { INotification } from '@global-torque/domain-types/notificationsTypes';

const sdk = vi.hoisted(() => ({
  list: vi.fn(),
  markAllRead: vi.fn(),
  markRead: vi.fn(),
}));
const { reportError, reportOfflineReadError } = vi.hoisted(() => ({ reportError: vi.fn(), reportOfflineReadError: vi.fn() }));
const userLoggedIn = ref(true);

vi.mock('@global-torque/invest-runtime/application-context', () => ({
  useInvestApplicationContext: () => ({
    createNotificationsSdkResource: () => sdk,
  }),
}));
vi.mock('@global-torque/invest-runtime/session', () => ({
  useSessionStore: () => ({ userLoggedIn }),
}));
vi.mock('@global-torque/ui-kit/breakpoints', () => ({
  useBreakpoints: () => ({ isTablet: ref(false) }),
}));
vi.mock('@global-torque/invest-runtime/error/errorReporting', () => ({ reportError, reportOfflineReadError }));
const getNotificationDestinationHref = vi.hoisted(() => vi.fn(() => '/host/notifications'));
vi.mock('../notificationFormatter.ts', () => ({
  getNotificationDestinationHref,
  NotificationFormatter: class {
    constructor(private readonly notification: INotification) {}
    format() {
      return {
        ...this.notification,
        isUnread: this.notification.status === 'unread',
        buttonHref: '/notifications',
        buttonText: 'View',
        tagText: this.notification.type,
        tagBackground: 'default',
      };
    }
  },
}));

import { useNotifications } from '../useNotifications.ts';

const notification = (id: number, overrides: Partial<INotification> = {}): INotification => ({
  id,
  user_id: 10,
  content: `Notification ${id}`,
  status: 'unread',
  type: 'investment_update',
  data: {
    obj: 'investment',
    object_id: 20,
    fields: { type: 'investment_update', object_id: 20, confirmed_shares: '2' },
  },
  created_at: '2026-08-19T00:00:00Z',
  updated_at: '2026-08-19T00:00:00Z',
  ...overrides,
});

describe('useNotifications', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    sdk.list.mockReset().mockResolvedValue({ data: [] });
    sdk.markAllRead.mockResolvedValue(undefined);
    sdk.markRead.mockResolvedValue(undefined);
  });

  it('loads, validates, formats, filters, and counts notifications in one model', async () => {
    const invalid = notification(2);
    invalid.data.fields.confirmed_shares = 2 as never;
    sdk.list.mockResolvedValue({
      data: [notification(1), invalid, notification(3, { status: 'read', type: 'profile_update' })],
    });
    const store = useNotifications();

    const loaded = await store.loadAll();
    store.isLoading = false;
    store.currentTab = 'investments';
    await nextTick();

    expect(loaded.map(item => item.id)).toEqual([1, 3]);
    expect(store.unreadNotificationsCount).toBe(1);
    expect(store.tableData.map(item => item.id)).toEqual([1]);
    expect(reportError).toHaveBeenCalledWith(
      expect.any(TypeError),
      'Ignored notification 2 because its share fields are invalid',
      { source: 'notifications', silent: true },
    );
  });

  it('marks one or all rows read through the canonical SDK resource', async () => {
    sdk.list.mockResolvedValue({ data: [notification(1), notification(2)] });
    const store = useNotifications();
    await store.loadAll();

    await store.markAsReadById(1);
    expect(sdk.markRead).toHaveBeenCalledWith({ id: 1 });
    expect(store.unreadNotificationsCount).toBe(1);

    await store.markAllAsRead();
    expect(sdk.markAllRead).toHaveBeenCalledOnce();
    expect(store.unreadNotificationsCount).toBe(0);
  });

  it('upserts parsed notifications by ID, rejects invalid shares, and hides internal rows', () => {
    const store = useNotifications();
    const invalid = notification(7);
    invalid.data.fields.confirmed_shares = 2 as never;

    store.updateNotificationsData(notification(5, { content: 'Original' }));
    store.updateNotificationsData(notification(5, { content: 'Replacement' }));
    store.updateNotificationsData(notification(6, { type: 'internal' }));
    store.updateNotificationsData(invalid);

    expect(store.formattedNotifications.find(item => item.id === 5)?.content).toBe('Replacement');
    expect(store.notificationUserData.map(item => item.id)).toEqual([5]);
    expect(store.unreadNotificationsCount).toBe(1);
  });

  describe('while the list loads', () => {
    const pendingList = () => {
      let resolve!: (rows: INotification[]) => void;
      let reject!: (error: Error) => void;
      sdk.list.mockImplementationOnce(() => new Promise((done, fail) => {
        resolve = rows => done({ data: rows });
        reject = fail;
      }));
      return { resolve: (rows: INotification[]) => resolve(rows), reject: (error: Error) => reject(error) };
    };
    const rows = (store: ReturnType<typeof useNotifications>) => (
      store.formattedNotifications.map(item => `${item.id} ${item.status}`)
    );

    it('sends one more request after the running one, however many calls come during it', async () => {
      const store = useNotifications();
      const [first, second] = [pendingList(), pendingList()];
      const requests = [store.loadAll(), store.loadAll(), store.loadAll()];
      expect(sdk.list).toHaveBeenCalledTimes(1);

      first.resolve([notification(1)]);
      expect((await requests[0]).map(item => item.id)).toEqual([1]);
      expect(rows(store)).toEqual(['1 unread']);

      await vi.waitFor(() => expect(sdk.list).toHaveBeenCalledTimes(2));
      second.resolve([notification(2), notification(1, { status: 'read' })]);
      await Promise.all(requests);
      expect(rows(store)).toEqual(['2 unread', '1 read']);
      expect(sdk.list).toHaveBeenCalledTimes(2);
    });

    // A push tap looks up its row in the store after its own load, also when the next load fails.
    it('has the rows of a load in the store when the load after it fails', async () => {
      const store = useNotifications();
      const [first, second] = [pendingList(), pendingList()];
      const tap = store.loadAll();
      const push = expect(store.loadAll()).rejects.toThrow('503');
      first.resolve([notification(1)]);
      await tap;
      await vi.waitFor(() => expect(sdk.list).toHaveBeenCalledTimes(2));
      second.reject(new Error('503'));
      await push;
      expect(rows(store)).toEqual(['1 unread']);
      expect(store.isLoadFailed).toBe(false);
    });

    it('starts the waiting request when the running one reaches its time limit', async () => {
      const store = useNotifications();
      sdk.list.mockImplementationOnce(({ timeoutMs }: { timeoutMs: number }) => new Promise((_, reject) => {
        setTimeout(() => reject(new Error('timeout')), timeoutMs);
      })).mockResolvedValueOnce({ data: [notification(1)] });
      vi.useFakeTimers();
      try {
        const hung = expect(store.loadAll()).rejects.toThrow('timeout');
        const waiting = store.loadAll();
        await vi.runAllTimersAsync();
        await hung;
        expect((await waiting).map(item => item.id)).toEqual([1]);
        expect(store.getAllState.error).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('sends nothing for a call that still waits when the session ends', async () => {
      const store = useNotifications();
      const running = pendingList();
      const requests = [store.loadAll(), store.loadAll()];
      store.resetAll();
      running.resolve([notification(1)]);
      expect((await Promise.all(requests))[1]).toEqual([]);
      expect(store.isListLoaded).toBe(false);
      expect(sdk.list).toHaveBeenCalledTimes(1);
      expect(rows(store)).toEqual([]);
    });

    it('keeps live updates and confirmed reads that the answer does not have yet', async () => {
      sdk.list.mockResolvedValueOnce({ data: [notification(1), notification(2)] });
      const store = useNotifications();
      await store.loadAll();
      const list = pendingList();
      const request = store.loadAll();
      await store.markAsReadById(1);
      store.updateNotificationsData(notification(3));
      list.resolve([notification(1), notification(2)]);
      await request;
      expect(rows(store)).toEqual(['3 unread', '1 read', '2 unread']);
    });

    it.each([
      ['answers', 'answers', ['2 read', '1 read']],
      ['answers', 'fails', ['1 read']],
      ['fails', 'answers', ['2 read', '1 read']],
    ])('fetches again when all rows are marked as read during a load that %s, and the new request %s', async (first, second, expected) => {
      sdk.list.mockResolvedValueOnce({ data: [notification(1)] });
      const store = useNotifications();
      await store.loadAll();
      const running = pendingList();
      if (second === 'fails') sdk.list.mockRejectedValueOnce(new Error('503'));
      else sdk.list.mockResolvedValueOnce({ data: [notification(2, { status: 'read' }), notification(1, { status: 'read' })] });
      const request = store.loadAll().catch(() => undefined);
      await store.markAllAsRead();
      // The server made this answer before the write. Row 2 is not on the screen yet.
      if (first === 'fails') running.reject(new Error('timeout'));
      else running.resolve([notification(2), notification(1)]);
      await request;
      expect(rows(store)).toEqual(expected);
      expect(store.getAllState.loading).toBe(false);
    });

    it('does not answer a caller from before a reset with the rows of the next session', async () => {
      const store = useNotifications();
      const previous = pendingList();
      const request = store.loadAll();
      store.resetAll();
      sdk.list.mockResolvedValueOnce({ data: [notification(2)] });
      await store.loadAll();
      previous.resolve([notification(1)]);
      expect((await request).map(item => item.id)).toEqual([1]);
      expect(rows(store)).toEqual(['2 unread']);
    });

    it('takes the row of the answer when it is newer than the live update', async () => {
      const store = useNotifications();
      const list = pendingList();
      const request = store.loadAll();
      store.updateNotificationsData(notification(1, { content: 'Live' }));
      list.resolve([notification(2), notification(1, { content: 'Newer', updated_at: '2026-08-20T00:00:00Z' })]);
      await request;
      expect(store.formattedNotifications.map(item => item.content)).toEqual(['Notification 2', 'Newer']);
    });

    it('takes the next answer as it is', async () => {
      const store = useNotifications();
      store.updateNotificationsData(notification(1));
      sdk.list.mockResolvedValue({ data: [notification(2)] });
      await store.loadAll();
      expect(rows(store)).toEqual(['2 unread']);
    });
  });

  it('reports a failed automatic load and keeps the failure for explicit callers', async () => {
    sdk.list.mockRejectedValue(new Error('503'));
    userLoggedIn.value = false;
    const store = useNotifications();
    userLoggedIn.value = true;
    await vi.waitFor(() => expect(store.getAllState.error).toBeInstanceOf(Error));
    expect(reportOfflineReadError).toHaveBeenCalledOnce();

    await expect(store.loadAll()).rejects.toThrow('503');
  });

  it('formats a notification again when only its object ID changes', () => {
    const store = useNotifications();
    const withObjectId = (objectId: number) => notification(5, {
      data: { obj: 'profile', object_id: objectId, fields: { type: 'profile_update' } },
    });

    store.updateNotificationsData(withObjectId(0));
    store.updateNotificationsData(withObjectId(55));

    expect(store.formattedNotifications.find(item => item.id === 5)?.data.object_id).toBe(55);
  });

  it('links View All through the host destination resolver', () => {
    expect(useNotifications().notificationsHref).toBe('/host/notifications');
    expect(getNotificationDestinationHref).toHaveBeenCalledWith({ name: 'notifications' });
  });

  it('resets server state, filters, cache, and sidebar state', async () => {
    sdk.list.mockResolvedValue({ data: [notification(1)] });
    const store = useNotifications();
    await store.loadAll();
    store.onSidebarToggle(true);

    store.resetAll();

    expect(store.formattedNotifications).toEqual([]);
    expect(store.getAllState.data).toBeUndefined();
    expect(store.isSidebarOpen).toBe(false);
  });

  it('ignores a notifications response that arrives after reset', async () => {
    let resolveList!: (value: { data: INotification[] }) => void;
    sdk.list.mockReturnValue(new Promise((resolve) => { resolveList = resolve; }));
    const store = useNotifications();
    const request = store.loadAll();

    store.resetAll();
    resolveList({ data: [notification(1)] });
    await request;

    expect(store.formattedNotifications).toEqual([]);
    expect(store.getAllState).toMatchObject({ data: undefined, loading: false, error: null });
  });
});
