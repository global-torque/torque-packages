import { beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';
import type { INotification, INotificationDataFields } from '@global-torque/domain-types/notificationsTypes';

const list = vi.hoisted(() => vi.fn());
vi.mock('@global-torque/invest-runtime/application-context', () => ({
  useInvestApplicationContext: () => ({ createNotificationsSdkResource: () => ({ list }) }),
}));
vi.mock('@global-torque/invest-runtime/session', () => ({ useSessionStore: () => ({ userLoggedIn: ref(true) }) }));
vi.mock('@global-torque/ui-kit/breakpoints', () => ({ useBreakpoints: () => ({ isTablet: ref(false) }) }));

import { useNotifications } from '../useNotifications.ts';

const profile = { ID: 55 };
const record = (
  type: string,
  obj: string,
  objectId: INotification['data']['object_id'],
  fields: Omit<INotificationDataFields, 'kyc_status' | 'accreditation_status' | 'object_id'> & Record<string, unknown>,
): INotification => ({
  id: 9101,
  user_id: 10,
  content: 'Update',
  status: 'unread',
  type,
  data: { obj, object_id: objectId, fields: { object_id: objectId, ...fields } as INotificationDataFields },
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
});

beforeEach(() => {
  setActivePinia(createPinia());
  list.mockReset();
});

// The formatter and the store run for real, so the entry points cannot drift apart.
it.each([
  ['investment', record('investment', 'investment', 123, { profile }), /\/profile\/55\/investment\/123\/timeline$/, 'See More Details'],
  ['wallet', record('wallet', 'wallet', 456, { profile }), /\/profile\/55\/wallet$/, 'See More Details'],
  ['new profile', record('profile', 'profile', 55, { profile: { ID: 55, kyc_status: 'new' } }), /\/profile\/55\/account$/, 'See More Details'],
  ['failed funding', record('wallet', 'transaction', 7, { profile, funding_status: 'failed' }), /\/contact-us$/, 'Contact Us'],
  ['document', record('document', 'filer', 8, { profile }), /\/notifications$/, 'More Info'],
])('opens the same screen for a %s record from the inbox and a live update', async (_, notification, href, buttonText) => {
  list.mockResolvedValue({ data: [structuredClone(notification)] });
  const inbox = useNotifications();
  await inbox.loadAll();
  const fromInbox = inbox.formattedNotifications[0];

  setActivePinia(createPinia());
  const live = useNotifications();
  live.updateNotificationsData(structuredClone(notification));
  const fromLive = live.formattedNotifications[0];

  expect(fromInbox.buttonHref).toMatch(href);
  expect(fromInbox.buttonText).toBe(buttonText);
  expect(fromLive.buttonHref).toBe(fromInbox.buttonHref);
});

it('updates the button of a cached record when only its object changes', () => {
  const inbox = useNotifications();
  const button = () => inbox.formattedNotifications[0];

  inbox.updateNotificationsData(record('profile', 'wallet', 55, {}));
  expect(button().buttonHref).toMatch(/\/notifications$/);
  inbox.updateNotificationsData(record('profile', 'profile', 55, {}));
  expect(button().buttonHref).toMatch(/\/profile\/55\/account$/);
  expect(button().buttonText).toBe('See More Details');
});
