import { beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';
import type { INotification } from '@global-torque/domain-types/notificationsTypes';
import { parseNativePushNotificationPayload } from '@global-torque/invest-runtime/native-push/core';

const list = vi.hoisted(() => vi.fn());
vi.mock('@global-torque/invest-runtime/application-context', () => ({
  useInvestApplicationContext: () => ({ createNotificationsSdkResource: () => ({ list }) }),
}));
vi.mock('@global-torque/invest-runtime/session', () => ({ useSessionStore: () => ({ userLoggedIn: ref(true) }) }));
vi.mock('@global-torque/ui-kit/breakpoints', () => ({ useBreakpoints: () => ({ isTablet: ref(false) }) }));

import { NotificationFormatter } from '../notificationFormatter.ts';
import { useNotifications } from '../useNotifications.ts';

const profile = { ID: 55 };
const record = (type: string, obj: string, objectId: number, fields: Record<string, unknown>): INotification => ({
  id: 9101,
  user_id: 10,
  content: 'Update',
  status: 'unread',
  type,
  data: { obj, object_id: objectId, fields: { object_id: objectId, ...fields } } as unknown as INotification['data'],
  created_at: '2026-12-28T00:00:00Z',
  updated_at: '2026-12-28T00:00:00Z',
});

beforeEach(() => {
  setActivePinia(createPinia());
  list.mockReset();
});

// The parser, the formatter and the store run for real, so the entry points cannot drift apart.
it.each([
  ['investment', record('investment', 'investment', 123, { profile }), /\/profile\/55\/investment\/123\/timeline$/, 'See More Details'],
  ['wallet', record('wallet', 'wallet', 456, { profile }), /\/profile\/55\/wallet$/, 'See More Details'],
  ['new profile', record('profile', 'profile', 55, { profile: { ID: 55, kyc_status: 'new' } }), /\/profile\/55\/account$/, 'See More Details'],
  ['failed funding', record('wallet', 'transaction', 7, { profile, funding_status: 'failed' }), /\/contact-us$/, 'Contact Us'],
  ['document', record('document', 'filer', 8, { profile }), /\/notifications$/, 'More Info'],
])('opens the same screen for a %s record from the inbox, a live update and a push', async (_, notification, href, buttonText) => {
  list.mockResolvedValue({ data: [structuredClone(notification)] });
  const inbox = useNotifications();
  await inbox.loadAll();
  const fromInbox = inbox.formattedNotifications[0];

  setActivePinia(createPinia());
  const live = useNotifications();
  live.updateNotificationsData(structuredClone(notification));
  const fromLive = live.formattedNotifications[0];

  // FCM delivers nested objects as JSON strings.
  const push = parseNativePushNotificationPayload({
    data: { ...notification, id: '9101', user_id: '10', data: JSON.stringify(notification.data) },
  });
  if (!push.ok) throw new Error(push.reason);

  expect(fromInbox.buttonHref).toMatch(href);
  expect(fromInbox.buttonText).toBe(buttonText);
  expect(fromLive.buttonHref).toBe(fromInbox.buttonHref);
  expect(new NotificationFormatter(push.notification).format().buttonHref).toBe(fromInbox.buttonHref);
});
