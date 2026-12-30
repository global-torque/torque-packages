import { beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { ref } from 'vue';
import type { INotification, INotificationDataFields } from '@global-torque/domain-types/notificationsTypes';
import { parseNativePushNotificationPayload, resolveNativePushTapHref } from '@global-torque/invest-runtime/native-push/core';

const list = vi.hoisted(() => vi.fn());
vi.mock('@global-torque/invest-runtime/application-context', () => ({
  useInvestApplicationContext: () => ({ createNotificationsSdkResource: () => ({ list }) }),
}));
vi.mock('@global-torque/invest-runtime/session', () => ({ useSessionStore: () => ({ userLoggedIn: ref(true) }) }));
vi.mock('@global-torque/ui-kit/breakpoints', () => ({ useBreakpoints: () => ({ isTablet: ref(false) }) }));

import { NotificationFormatter } from '../notificationFormatter.ts';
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

const format = (value: unknown) => new NotificationFormatter(value as INotification).format().buttonHref;
const fallback = '/inbox?tab=all#top';
const tap = (notification: INotification, lookupId?: unknown, formatHref: (value: unknown) => string = format) => {
  const inboxHref = format(record('document', 'filer', 1, {}));
  return resolveNativePushTapHref(
    { data: { notification: JSON.stringify(notification), notification_id: lookupId } },
    (value) => {
      const href = formatHref(value);
      return href === inboxHref ? fallback : href;
    },
    fallback,
  );
};
const lookup = '/inbox?tab=all&notification_id=9101#top';

it.each([
  ['a valid record', record('wallet', 'wallet', 456, { profile }), '9101', /\/profile\/55\/wallet$/],
  ['a record that names no screen', record('document', 'filer', 8, { profile }), '9101', lookup],
  ['a record that names no screen and an ID of another record', record('document', 'filer', 8, { profile }), '9102', fallback],
  ['a record that names no screen and a malformed lookup ID', record('document', 'filer', 8, { profile }), '09101', fallback],
  ['conflicting profile IDs', record('wallet', 'wallet', 456, { profile, profile_id: 66 }), '9101', lookup],
  ['a malformed object ID', record('investment', 'investment', '0123', { profile, object_id: 123 }), '9101', lookup],
  ['a malformed object ID and no lookup ID', record('investment', 'investment', '0123', { profile, object_id: 123 }), undefined, fallback],
  ['different investment IDs', record('investment', 'investment', 124, { profile, object_id: 123 }), '9101', lookup],
  ['different investment IDs and no lookup ID', record('investment', 'investment', 124, { profile, object_id: 123 }), undefined, fallback],
  ['different wallet IDs', record('wallet', 'wallet', 457, { profile, object_id: 456 }), '9101', lookup],
  ['different wallet IDs and no lookup ID', record('wallet', 'wallet', 457, { profile, object_id: 456 }), undefined, /\/profile\/55\/wallet$/],
  ['failed funding, different IDs and no lookup ID', record('wallet', 'wallet', 457, { profile, object_id: 456, funding_status: 'failed' }), undefined, /\/contact-us$/],
  ['different investment IDs and an ID of another record', record('investment', 'investment', 124, { profile, object_id: 123 }), '9102', fallback],
  ['a malformed object ID and an ID of another record', record('investment', 'investment', 'invalid', { profile, object_id: 123 }), '9102', fallback],
  ['different wallet IDs and an ID of another record', record('wallet', 'wallet', 457, { profile, object_id: 456 }), '9102', /\/profile\/55\/wallet$/],
  // Older records can have the object ID only in `fields`.
  ['no data.object_id on an investment', record('investment', 'investment', undefined, { profile: { ID: '55' }, object_id: '123' }), undefined, /\/profile\/55\/investment\/123\/timeline$/],
  ['no data.object_id on a profile', record('profile', 'profile', undefined, { object_id: 55 }), undefined, /\/profile\/55\/account$/],
  ['no data.object_id on a wallet without a profile', record('wallet', 'wallet', undefined, { object_id: 456 }), undefined, fallback],
  ['no data.object_id and different profile IDs', record('wallet', 'wallet', undefined, { profile: { ID: 55, id: 66 }, object_id: 456 }), undefined, fallback],
  ['no data.object_id and a malformed profile ID', record('wallet', 'wallet', undefined, { profile: { ID: '055' }, object_id: 456 }), undefined, fallback],
  ['a malformed ID of its own', { ...record('wallet', 'wallet', 456, { profile }), id: '09101' as never }, '9101', lookup],
  ['a malformed ID of its own and no lookup ID', { ...record('wallet', 'wallet', 456, { profile }), id: '09101' as never }, undefined, /\/profile\/55\/wallet$/],
  ['an ID of its own that is not a number', { ...record('wallet', 'wallet', 456, { profile }), id: 'bad' as never }, undefined, /\/profile\/55\/wallet$/],
  ['an empty ID of its own', { ...record('wallet', 'wallet', 456, { profile }), id: '' as never }, undefined, /\/profile\/55\/wallet$/],
])('routes a push tap with %s', (_, notification, lookupId, expected) => {
  const href = tap(notification, lookupId);
  if (typeof expected === 'string') expect(href).toBe(expected);
  else expect(href).toMatch(expected);
});

it('looks a record up when the host cannot format it, and an ID-only push', () => {
  const broken = () => {
    throw new Error('bad record');
  };
  expect(tap(record('wallet', 'wallet', 456, { profile }), '9101', broken)).toBe(lookup);
  expect(resolveNativePushTapHref({ data: { notification_id: '9101' } }, format, fallback)).toBe(lookup);
});

const without = (value: Record<string, unknown>, key: string) => (
  Object.fromEntries(Object.entries(value).filter(([name]) => name !== key))
);

const inbox = format(record('document', 'filer', 1, {}));
const full = record('investment', 'investment', 123, { profile }) as unknown as Record<string, unknown>;
const brokenValues = [null, '', 'broken', 0, [], {}, { toString: null, valueOf: null }, [{ toString: null, valueOf: null }]];

// Every way to lose or break one field of the record, except its own ID.
const brokenRecords = () => {
  const data = full.data as Record<string, unknown>;
  const records: Array<[string, Record<string, unknown>]> = [];
  for (const [place, holder] of [['record', full], ['data', data], ['fields', data.fields as Record<string, unknown>]] as const) {
    const put = (value: Record<string, unknown>) => {
      if (place === 'record') return value;
      return { ...full, data: place === 'data' ? value : { ...data, fields: value } };
    };
    for (const key of Object.keys(holder).filter(name => !(place === 'record' && name === 'id'))) {
      records.push([`no ${place}.${key}`, put(without(holder, key))]);
      for (const value of brokenValues) records.push([`${place}.${key} ${JSON.stringify(value)}`, put({ ...holder, [key]: value })]);
    }
  }
  // Only the ID and one more field are left.
  for (const key of Object.keys(without(full, 'id'))) records.push([`only ${key}`, { id: 9101, [key]: full[key] }]);
  return records;
};
const shapes: Array<[string, (value: Record<string, unknown>) => Record<string, unknown>]> = [
  ...['notification', 'notificationPayload', 'notification_payload', 'notification_payload_json', 'native_push_notification', 'payload', 'raw']
    .map(key => [key, (value: Record<string, unknown>) => ({ [key]: JSON.stringify(value) })] as [string, (value: Record<string, unknown>) => Record<string, unknown>]),
  ['flat', value => (value.data === undefined ? value : { ...value, data: JSON.stringify(value.data) })],
];

// A push is a record as soon as it has its own ID, whatever else in it is broken.
it('never opens another record, and still looks its own one up, whatever field is broken', () => {
  const wrong: string[] = [];
  for (const [shape, build] of shapes) for (const [name, value] of brokenRecords()) {
    const open = (id: string) => resolveNativePushTapHref({ data: { ...build(value), notification_id: id } }, format, inbox);
    if (open('9102').includes('notification_id')) wrong.push(`${shape}, ${name}: opens 9102`);
    if (!/notification_id=9101|\/profile\/55\/|\/contact-us|\/offers/.test(open('9101'))) wrong.push(`${shape}, ${name}: ${open('9101')}`);
  }
  expect(wrong).toEqual([]);
});

it('does not look another record up when the own ID is malformed', () => {
  const wrong: string[] = [];
  for (const [shape, build] of shapes) for (const id of ['09101', '9101.5', '9101.999999999999999', '9102e0', 'broken', -1, true, [], { toString: null, valueOf: null }]) {
    // Without `obj` the record names no screen, so only the lookup is left.
    const href = resolveNativePushTapHref({ data: { ...build({ ...full, id, data: {} }), notification_id: '9102' } }, format, inbox);
    if (href !== inbox) wrong.push(`${shape}, ${JSON.stringify(id)}: ${href}`);
  }
  expect(wrong).toEqual([]);
});

it('opens the record of the push when the values around it have an ID of their own', () => {
  const push = { id: 'event-5', type: 'push', status: 'sent', notification: JSON.stringify(full) };
  for (const id of ['9101', undefined]) {
    expect(resolveNativePushTapHref({ id: '5', data: { ...push, notification_id: id } }, format, inbox)).toBe(format(full));
  }
});

it('does not take the title and text of the push for a record', () => {
  const push = { ...without(full, 'data'), notification: { title: 'Update', body: 'Text' }, notification_id: '9102' };
  expect(resolveNativePushTapHref({ data: push }, format, inbox)).toBe(inbox);
});

it.each(['payload', 'raw', 'notification'])('does not look another record up when only the ID is left in %s', (key) => {
  const open = (id: string) => resolveNativePushTapHref({ data: { [key]: '{"id":9101}', notification_id: id } }, format, fallback);
  expect(open('9102')).toBe(fallback);
  expect(open('9101')).toBe(lookup);
});

it('opens the inbox when the push holds two records with different malformed IDs', () => {
  const push = { notification: JSON.stringify({ ...full, id: 'one' }), payload: JSON.stringify({ ...full, id: 'two' }) };
  expect(resolveNativePushTapHref({ data: push }, format, inbox)).toBe(inbox);
});

it('opens the inbox when the push holds two different records, complete or broken', () => {
  const wrong: string[] = [];
  const other = { ...full, id: 9102 };
  for (const [first, buildFirst] of shapes) for (const [second, buildSecond] of shapes.filter(([name]) => name !== first)) {
    for (const [name, value] of [['complete', full], ['no status', without(full, 'status')], ['no data', without(full, 'data')]] as const) {
      for (const id of ['9101', '9102', undefined]) {
        const href = resolveNativePushTapHref({ data: { ...buildFirst(value), ...buildSecond(other), notification_id: id } }, format, inbox);
        // A broken record around an embedded one cannot be told from ordinary push data.
        if (first === 'flat' && name !== 'complete') expect(href).toMatch(/\/profile\/55\/|\/notifications$/);
        else if (href !== inbox) wrong.push(`${first} ${name} and ${second}, ${id}: ${href}`);
      }
    }
  }
  expect(wrong).toEqual([]);
});

it('does not take another ID in the push for the ID of a record', () => {
  const open = (payload: unknown) => resolveNativePushTapHref(payload, format, fallback);
  const { data } = record('document', 'filer', 8, { profile });

  // The ID of the push message, and an ID next to `notification_id` that belongs to no record.
  expect(open({ id: '1767016348000000', data: { ...data, notification_id: '9101' } })).toBe(lookup);
  expect(open({ data: { id: '5', notification_id: '9101' } })).toBe(lookup);
  // The message is the record itself, so its ID is the record's ID.
  const message = { ...record('document', 'filer', 8, { profile }), id: 9102 };
  const push = { ...message, data: { ...message.data, notification_id: '9101' } };
  expect(resolveNativePushTapHref(push, format, format(message))).toBe(format(message));
  expect(open({ notification: { title: 'Update', body: 'Text' }, data: { notification_id: '9101' } })).toBe(lookup);
});

it('reads push data that was encoded more than once', () => {
  const twice = (value: unknown) => ({ data: JSON.stringify(JSON.stringify(value)) });
  expect(resolveNativePushTapHref(twice({ notification_id: '9101' }), format, fallback)).toBe(lookup);
  expect(resolveNativePushTapHref(twice(record('wallet', 'wallet', 456, { profile })), format, fallback)).toMatch(/\/profile\/55\/wallet$/);
});

it('sends a push without a lookup ID and an inbox button to the same screen for every ID and event', () => {
  const ids = [0, '', '0', 55, '55', 66, '066', 'bad', -1, 1.5, true];
  const named = [{}, { profile: { ID: 55 } }, { profile_id: '66' }, { profile: { ID: 55, id: 66 } }, { profile: { ID: 'bad' } }];
  const events = [{}, { kyc_status: 'declined' }, { funding_status: 'failed' }, { accreditation_status: 'expired' }];
  const mismatches: string[] = [];
  for (const type of ['investment', 'wallet', 'profile', 'document', 'general']) {
    for (const obj of ['profile', 'wallet']) {
      for (const dataId of [undefined, null, ...ids]) for (const fieldsId of [undefined, null, ...ids]) for (const name of named) for (const event of events) {
        const notification = record(type, obj, dataId as INotification['data']['object_id'], { ...name, ...event, object_id: fieldsId });
        const inbox = format(notification);
        const push = resolveNativePushTapHref({ data: { notification: JSON.stringify(notification) } }, format, format(record('document', 'filer', 1, {})));
        if (push !== inbox) mismatches.push(JSON.stringify([notification.data, inbox, push]));
      }
    }
  }
  expect(mismatches).toEqual([]);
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
