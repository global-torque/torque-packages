import { afterEach, describe, expect, it } from 'vitest';
import {
  NotificationFormatter,
  setNotificationDestinationHrefResolver,
} from '../notificationFormatter.ts';
import type {
  INotification,
  INotificationDataFields,
  NotificationDestination,
} from '@global-torque/domain-types/notificationsTypes';

const createNotification = (
  overrides: Partial<INotification> = {},
): INotification => ({
  id: 1,
  user_id: 10,
  content: 'Wallet updated',
  status: 'unread',
  type: 'wallet_update',
  data: {
    obj: 'notification',
    object_id: 20,
    fields: {
      type: 'wallet_update',
      object_id: 20,
    },
  },
  created_at: '2026-04-08T17:37:45Z',
  updated_at: '2026-04-08T17:38:45Z',
  ...overrides,
});

// Backend records carry partial profiles and string IDs, so the fixtures stay loosely typed.
const withFields = (type: string, fields: Record<string, unknown>, obj = 'notification'): INotification => createNotification({
  type,
  data: { obj, object_id: 0, fields: { type, ...fields } as INotificationDataFields },
});

describe('NotificationFormatter', () => {
  afterEach(() => {
    setNotificationDestinationHrefResolver(undefined);
  });

  it.each<[string, INotification, NotificationDestination]>([
    ['declined KYC on an investment', withFields('investment_update', { object_id: 123, kyc_status: 'declined', profile: { ID: 55 } }), { name: 'contact' }],
    ['failed funding on a wallet', withFields('wallet_update', { object_id: 456, funding_status: 'failed', profile: { ID: 55 } }), { name: 'contact' }],
    ['expired accreditation', withFields('profile_update', { object_id: 55, accreditation_status: 'expired' }, 'profile'), { name: 'profile.accreditation', params: { profileId: 55 } }],
    ['an investment of profile 55', withFields('investment_update', { object_id: '123', profile: { ID: '55' } }), { name: 'investment.timeline', params: { profileId: 55, id: 123 } }],
    ['an investment without a profile', withFields('investment_update', { object_id: 123 }), { name: 'notifications' }],
    ['a wallet of profile 55', withFields('wallet_update', { object_id: 456, profile: { id: 55 } }), { name: 'profile.wallet', params: { profileId: 55 } }],
    ['a wallet of profile 55 through profile_id', withFields('wallet_update', { object_id: 456, profile_id: 55 }), { name: 'profile.wallet', params: { profileId: 55 } }],
    ['a wallet whose object ID is not a profile', withFields('wallet_update', { object_id: 456 }), { name: 'notifications' }],
    ['a wallet whose profile_id conflicts with its profile', withFields('wallet_update', { object_id: 456, profile_id: 66, profile: { ID: 55 } }), { name: 'notifications' }],
    ['an investment of profile 55 through profile_id', withFields('investment_update', { object_id: 123, profile_id: '55' }), { name: 'investment.timeline', params: { profileId: 55, id: 123 } }],
    ['a wallet whose profile has a zero ID and a real id', withFields('wallet_update', { object_id: 456, profile: { ID: '0', id: 55 } }), { name: 'profile.wallet', params: { profileId: 55 } }],
    ['a wallet with conflicting profile IDs', withFields('wallet_update', { object_id: 456, profile: { ID: 55, id: 66 } }), { name: 'notifications' }],
    ['a wallet with a malformed profile ID', withFields('wallet_update', { object_id: 456, profile: { ID: '055' } }), { name: 'notifications' }],
    ['a wallet with an unsafe profile ID', withFields('wallet_update', { object_id: 456, profile: { ID: 2 ** 53 } }), { name: 'notifications' }],
    ['a profile update without a nested profile', withFields('profile_update', { object_id: 55 }, 'profile'), { name: 'profile.account', params: { profileId: 55 } }],
    ['a document update', withFields('document_update', { object_id: 7, profile: { ID: 55 } }), { name: 'notifications' }],
    ['a new profile status on a general update', withFields('general', { profile: { kyc_status: 'new' } }), { name: 'offers' }],
    ['an unknown type', withFields('mystery', { object_id: 9 }), { name: 'notifications' }],
    ['an investment with a malformed object ID', withFields('investment_update', { object_id: '12a', profile: { ID: 55 } }), { name: 'notifications' }],
    ['expired accreditation on an investment without a profile', withFields('investment_update', { object_id: 123, accreditation_status: 'expired' }), { name: 'notifications' }],
    ['accreditation without any ID', withFields('profile_update', { accreditation_status: 'declined' }), { name: 'notifications' }],
    ['a profile update whose object and profile_id conflict', withFields('profile_update', { object_id: 55, profile_id: 66 }, 'profile'), { name: 'notifications' }],
    ['expired accreditation on a document without a profile', withFields('document_update', { object_id: 7, accreditation_status: 'expired' }), { name: 'notifications' }],
    ['an accreditation update on a profile object', withFields('accreditation_update', { object_id: 55, accreditation_status: 'expired' }, 'profile'), { name: 'profile.accreditation', params: { profileId: 55 } }],
    ['a profile update whose object is a wallet', withFields('profile_update', { object_id: 456 }, 'wallet'), { name: 'notifications' }],
    ['a profile whose ID is only on data', createNotification({ type: 'profile_update', data: { obj: 'profile', object_id: 55, fields: { type: 'profile_update' } } }), { name: 'profile.account', params: { profileId: 55 } }],
    ['a profile with different IDs on fields and data', createNotification({ type: 'profile_update', data: { obj: 'profile', object_id: 66, fields: { type: 'profile_update', object_id: 55, profile_id: 55 } } }), { name: 'notifications' }],
    ['a wallet of profile 55 with different object IDs', createNotification({ type: 'wallet_update', data: { obj: 'wallet', object_id: 457, fields: { type: 'wallet_update', object_id: 456, profile_id: 55 } } }), { name: 'profile.wallet', params: { profileId: 55 } }],
    ['an investment with a malformed ID on data', createNotification({ type: 'investment_update', data: { obj: 'investment', object_id: '0123' as never, fields: { type: 'investment_update', object_id: 123, profile_id: 55 } } }), { name: 'notifications' }],
    ['a profile with a malformed ID on fields', createNotification({ type: 'profile_update', data: { obj: 'profile', object_id: 66, fields: { type: 'profile_update', object_id: 'bad' as never, profile: { ID: 55 } as never } } }), { name: 'notifications' }],
    ['an investment with different IDs on fields and data', createNotification({ type: 'investment_update', data: { obj: 'investment', object_id: 124, fields: { type: 'investment_update', object_id: 123, profile_id: 55 } } }), { name: 'notifications' }],
  ])('sends %s to one destination', (_, notification, destination) => {
    expect(new NotificationFormatter(notification).format().destination).toEqual(destination);
  });

  it.each([
    ['a profile update of a new user', withFields('profile_update', { object_id: 55, profile: { ID: 55, kyc_status: 'new' } }, 'profile'), 'profile.account', 'See More Details'],
    ['a new user on a general update', withFields('general', { profile: { kyc_status: 'new' } }), 'offers', 'Start Investing'],
    ['declined KYC with conflicting object IDs', createNotification({ type: 'investment', data: { obj: 'investment', object_id: 124, fields: { type: 'investment', object_id: 123, profile_id: 55, kyc_status: 'declined' } } }), 'contact', 'Contact Us'],
    ['a new user with declined KYC', withFields('profile_update', { object_id: 55, kyc_status: 'declined', profile: { ID: 55, kyc_status: 'new' } }, 'profile'), 'contact', 'Contact Us'],
    ['expired accreditation', withFields('profile_update', { object_id: 55, accreditation_status: 'expired' }, 'profile'), 'profile.accreditation', 'Provide info'],
    ['expired accreditation without a profile', withFields('investment_update', { object_id: 123, accreditation_status: 'expired' }), 'notifications', 'More Info'],
    ['an investment without a profile', withFields('investment_update', { object_id: 123 }), 'notifications', 'More Info'],
    ['a document', withFields('document_update', { object_id: 7, profile: { ID: 55, kyc_status: 'new' } }), 'notifications', 'More Info'],
  ])('labels the button of %s after the screen it opens', (_, notification, destination, buttonText) => {
    const formatted = new NotificationFormatter(notification).format();
    expect([formatted.destination.name, formatted.buttonText]).toEqual([destination, buttonText]);
  });

  it('builds the link from the host resolver and falls back to configured links', () => {
    const notification = withFields('wallet_update', { object_id: 456, profile_id: 55 });

    expect(new NotificationFormatter(notification).format().buttonHref).toMatch(/\/profile\/55\/wallet$/);

    setNotificationDestinationHrefResolver(destination => (
      destination.name === 'profile.wallet' ? `/dashboard/p/${destination.params.profileId}/w` : undefined
    ));
    expect(new NotificationFormatter(notification).format().buttonHref).toBe('/dashboard/p/55/w');

    const contact = withFields('wallet_update', { object_id: 456, funding_status: 'failed' });
    expect(new NotificationFormatter(contact).format().buttonHref).toMatch(/\/contact-us$/);

    setNotificationDestinationHrefResolver(() => '  ');
    expect(new NotificationFormatter(notification).format().buttonHref).toMatch(/\/profile\/55\/wallet$/);

    setNotificationDestinationHrefResolver(() => {
      throw new Error('Missing required param');
    });
    expect(new NotificationFormatter(notification).format().buttonHref).toMatch(/\/profile\/55\/wallet$/);
  });

  it('capitalizes default notification tag text without changing the rest', () => {
    const formatted = new NotificationFormatter(createNotification()).format();

    expect(formatted.tagText).toBe('Wallet_update');
    expect(formatted.isNotificationWallet).toBe(true);
    expect(formatted.isUnread).toBe(true);
  });

  it('keeps special profile notification tag text unchanged', () => {
    const formatted = new NotificationFormatter(createNotification({
      type: 'profile_update',
    })).format();

    expect(formatted.tagText).toBe('Investment Profile');
  });

  it('rejects numeric aggregate share tokens at the notification boundary', () => {
    const notification = createNotification();
    notification.data.fields.confirmed_shares = 2 as never;
    expect(() => new NotificationFormatter(notification))
      .toThrow('confirmed_shares must be a canonical decimal string');
  });
});
