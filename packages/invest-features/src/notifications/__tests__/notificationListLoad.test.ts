import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { INotification } from '@global-torque/domain-types/notificationsTypes';

const list = vi.hoisted(() => vi.fn());
const userLoggedIn = ref(true);

vi.mock('@global-torque/invest-runtime/application-context', () => ({
  useInvestApplicationContext: () => ({
    createNotificationsSdkResource: () => ({ list, markAllRead: vi.fn(), markRead: vi.fn() }),
  }),
}));
vi.mock('@global-torque/invest-runtime/session', () => ({ useSessionStore: () => ({ userLoggedIn }) }));
vi.mock('@global-torque/ui-kit/breakpoints', () => ({ useBreakpoints: () => ({ isTablet: ref(false) }) }));
vi.mock('@global-torque/invest-runtime/error/errorReporting', () => ({
  reportError: vi.fn(),
  reportOfflineReadError: vi.fn(),
}));
vi.mock('../notificationFormatter.ts', () => ({
  getNotificationDestinationHref: () => '/notifications',
  NotificationFormatter: class {
    constructor(private readonly notification: INotification) {}
    format() { return { ...this.notification }; }
  },
}));

import VNotificationTable from '../components/VNotificationTable.vue';
import VNotificationBadge from '../components/VNotificationBadge.vue';
import { useNotifications } from '../useNotifications.ts';

const notification = (id: number): INotification => ({
  id,
  user_id: 10,
  content: `Notification ${id}`,
  status: 'unread',
  type: 'investment_update',
  data: { obj: 'investment', object_id: 20, fields: { type: 'investment_update', object_id: 20 } },
  created_at: '2026-08-19T00:00:00Z',
  updated_at: '2026-08-19T00:00:00Z',
});

// The table keeps its skeleton for half a second after a request.
const settle = async () => {
  await flushPromises();
  await vi.advanceTimersByTimeAsync(500);
};

describe('notification list load', () => {
  let wrapper: VueWrapper;
  const mountTable = () => {
    wrapper = mount(VNotificationTable, {
      global: {
        stubs: {
          VUrlSyncedTabs: true,
          VFilter: true,
          VNotificationTableItem: { props: ['data'], template: '<tr data-testid="row"><td>{{ data.content }}</td></tr>' },
        },
      },
    });
  };
  const rows = () => wrapper.findAll('[data-testid="row"]').map(row => row.text());
  const alert = () => wrapper.find('[role="alert"]');

  beforeEach(() => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
    list.mockReset();
    userLoggedIn.value = true;
  });
  afterEach(() => {
    wrapper.unmount();
    vi.useRealTimers();
  });

  it('shows a failed first load as an error, and loads the list again only when asked', async () => {
    list.mockRejectedValueOnce(new Error('503')).mockRejectedValueOnce(new Error('503'))
      .mockResolvedValueOnce({ data: [notification(1)] });
    const store = useNotifications();
    mountTable();
    store.loadData();
    await settle();
    expect(alert().exists()).toBe(true);
    expect(wrapper.text()).not.toContain('no notifications');

    // Opening the list again keeps the error and sends nothing.
    store.loadData();
    await settle();
    expect(list).toHaveBeenCalledTimes(1);

    await alert().get('button').trigger('click');
    await settle();
    expect(alert().exists()).toBe(true);

    await alert().get('button').trigger('click');
    await settle();
    expect(alert().exists()).toBe(false);
    expect(rows()).toEqual(['Notification 1']);
    expect(list).toHaveBeenCalledTimes(3);
  });

  it('keeps the error next to a live notification, because the rest of the list is still missing', async () => {
    list.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce({ data: [notification(2), notification(1)] });
    const store = useNotifications();
    mountTable();
    store.loadData();
    await settle();
    store.updateNotificationsData(notification(2));
    await settle();
    expect(rows()).toEqual(['Notification 2']);
    expect(alert().exists()).toBe(true);

    await alert().get('button').trigger('click');
    await settle();
    expect(rows()).toEqual(['Notification 2', 'Notification 1']);
    expect(alert().exists()).toBe(false);
  });

  it('keeps the loaded rows on the screen while a push refreshes the list', async () => {
    list.mockResolvedValueOnce({ data: [notification(1)] });
    const store = useNotifications();
    mountTable();
    await store.loadAll();
    await settle();

    let answer!: (value: unknown) => void;
    list.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    const refresh = store.loadAll();
    await settle();
    expect(rows()).toEqual(['Notification 1']);

    answer({ data: [notification(2), notification(1)] });
    await refresh;
    await settle();
    expect(rows()).toEqual(['Notification 2', 'Notification 1']);
  });

  it('keeps a loaded list without an error when only its refresh fails', async () => {
    list.mockResolvedValueOnce({ data: [notification(1)] }).mockRejectedValueOnce(new Error('503'));
    const store = useNotifications();
    mountTable();
    await store.loadAll();
    await store.loadAll().catch(() => undefined);
    await settle();
    expect(rows()).toEqual(['Notification 1']);
    expect(alert().exists()).toBe(false);
  });

  it('does not call an empty list empty when its refresh fails', async () => {
    list.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(new Error('503'));
    const store = useNotifications();
    mountTable();
    await store.loadAll();
    await settle();
    expect(alert().exists()).toBe(false);
    await store.loadAll().catch(() => undefined);
    await settle();
    expect(alert().exists()).toBe(true);
  });

  it.each(['the start', 'a reset'])('loads the list when a live notification comes before it, after %s', async (start) => {
    list.mockResolvedValue({ data: [notification(2), notification(1)] });
    if (start === 'a reset') {
      await useNotifications().loadAll();
      userLoggedIn.value = false;
      useNotifications().resetAll();
      list.mockClear();
    }
    useNotifications().updateNotificationsData(notification(2));
    userLoggedIn.value = true;
    wrapper = mount(VNotificationBadge);
    await settle();
    await nextTick();
    expect(list).toHaveBeenCalledOnce();
    expect(useNotifications().unreadNotificationsCount).toBe(2);
  });
});
