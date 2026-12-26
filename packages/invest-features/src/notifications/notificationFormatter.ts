import { capitalizeFirstLetter } from '@global-torque/invest-core/formatting/display';
import { getInvestDataAppLinks } from '@global-torque/invest-data/service/dataClientConfig';
import type {
  INotification,
  IFormattedNotification,
  INotificationDataFields,
  NotificationDestination,
} from '@global-torque/domain-types/notificationsTypes';
import { assertNotificationShareFields } from '@global-torque/invest-core/notifications/shareFields';
import { reportError } from '@global-torque/invest-runtime/error/errorReporting';

/** Builds a host URL for a destination. Returns undefined to use the configured links. */
export type NotificationDestinationHrefResolver = (destination: NotificationDestination) => string | undefined;

let destinationHrefResolver: NotificationDestinationHrefResolver | undefined;

/** A host registers its resolver here, so its route registry owns notification URLs. */
export function setNotificationDestinationHrefResolver(resolver: NotificationDestinationHrefResolver | undefined): void {
  destinationHrefResolver = resolver;
}

/** A positive safe integer or its canonical decimal string. */
function toPositiveId(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return undefined;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : undefined;
}

/** An empty value as the backend sends it: missing, null, zero or an empty string. */
function isEmptyId(value: unknown): boolean {
  return value === undefined || value === null || value === 0 || value === '' || value === '0';
}

/**
 * The record's object ID. `fields.object_id` keeps priority, as before; native
 * push payloads may carry it only as `data.object_id`.
 */
function recordObjectId(fieldsValue: unknown, dataValue: unknown): number | undefined {
  return toPositiveId(isEmptyId(fieldsValue) ? dataValue : fieldsValue);
}

/**
 * The profile named by the record: the nested profile or `profile_id`.
 * `null` means a named profile is malformed or the names conflict, so no other ID
 * may stand in for it.
 */
function namedProfileId(fields: INotificationDataFields): number | null | undefined {
  const profile = fields.profile as { ID?: unknown; id?: unknown } | undefined;
  const values = [profile?.ID, profile?.id, fields.profile_id].filter(value => !isEmptyId(value));
  const ids = values.map(toPositiveId);
  if (ids.some(id => id === undefined)) return null;
  if (new Set(ids).size > 1) return null;
  return ids[0];
}

/**
 * The profile of a profile record. Only a profile record may use its object ID as
 * the profile ID, and a named profile that differs from it is a conflict.
 */
function profileRecordId(namedId: number | null | undefined, objectId: number | undefined): number | undefined {
  if (namedId === null) return undefined;
  if (namedId === undefined) return objectId;
  return objectId === undefined || objectId === namedId ? namedId : undefined;
}

/**
 * Chooses where a notification action leads. The order matters: a failed funding
 * on a wallet goes to Contact, not to the wallet. Without a valid ID the action
 * opens Notifications rather than a guessed screen.
 */
export function selectNotificationDestination(notification: INotification): NotificationDestination {
  const type = (notification?.type || '').toLowerCase();
  const fields = notification?.data?.fields ?? ({} as INotificationDataFields);
  const objectId = recordObjectId(fields.object_id, notification?.data?.object_id);
  const namedId = namedProfileId(fields);
  const profileId = namedId ?? undefined;
  const isInvestment = type.includes('investment');
  const isWallet = type.includes('wallet');
  // On other records the object ID is the wallet, investment or document, as their
  // repositories read it, so only a named profile may supply the profile.
  const ownProfileId = type.includes('profile') ? profileRecordId(namedId, objectId) : profileId;

  if (fields.kyc_status === 'declined' || fields.funding_status === 'failed') {
    return { name: 'contact' };
  }
  if (fields.accreditation_status === 'declined' || fields.accreditation_status === 'expired') {
    return ownProfileId
      ? { name: 'profile.accreditation', params: { profileId: ownProfileId } }
      : { name: 'notifications' };
  }
  if (isInvestment) {
    return profileId && objectId
      ? { name: 'investment.timeline', params: { profileId, id: objectId } }
      : { name: 'notifications' };
  }
  if (type.includes('document')) return { name: 'notifications' };
  if (isWallet) {
    return ownProfileId
      ? { name: 'profile.wallet', params: { profileId: ownProfileId } }
      : { name: 'notifications' };
  }
  if (type.includes('profile')) {
    return ownProfileId
      ? { name: 'profile.account', params: { profileId: ownProfileId } }
      : { name: 'notifications' };
  }
  if (fields.profile?.kyc_status === 'new') return { name: 'offers' };
  return { name: 'notifications' };
}

/** The URL for a destination: the host resolver first, then the configured links. */
export function getNotificationDestinationHref(destination: NotificationDestination): string {
  try {
    const resolved = destinationHrefResolver?.(destination)?.trim();
    if (resolved) return resolved;
  }
  catch (error) {
    // A host that cannot build this route must not break the whole inbox.
    reportError(error, 'Failed to build a notification link', { source: 'notifications', silent: true });
  }

  const links = getInvestDataAppLinks();
  switch (destination.name) {
    case 'contact': return links.contactUs;
    case 'offers': return links.offers;
    case 'profile.accreditation': return links.profileAccreditation(destination.params.profileId);
    case 'investment.timeline':
      return links.investmentTimeline(destination.params.profileId, String(destination.params.id));
    case 'profile.wallet': return links.profileWallet(destination.params.profileId);
    case 'profile.account': return links.profileAccount(destination.params.profileId);
    case 'notifications': return links.notifications;
    default: {
      // A new destination must get a configured link here.
      const unknownDestination: never = destination;
      void unknownDestination;
      return links.notifications;
    }
  }
}

export class NotificationFormatter {
  private readonly notification: INotification;

  private readonly typeLower: string;

  private readonly fields: INotificationDataFields;

  constructor(notification: INotification) {
    assertNotificationShareFields(notification);
    this.notification = notification;
    this.typeLower = (notification?.type || '').toLowerCase();
    this.fields = notification?.data?.fields ?? {};
  }

  format(): IFormattedNotification {
    const isNotificationInvestment = this.typeLower.includes('investment');
    const isNotificationDocument = this.typeLower.includes('document');
    const isNotificationSystem = this.typeLower.includes('system');
    const isNotificationWallet = this.typeLower.includes('wallet');
    const isNotificationProfile = this.typeLower.includes('profile');
    const isNotificationUser = this.typeLower.includes('user');

    const kycDeclined = this.fields.kyc_status === 'declined';
    const accreditationDeclined = this.fields.accreditation_status === 'declined';
    const accreditationExpired = this.fields.accreditation_status === 'expired';
    const isStart = this.fields.profile?.kyc_status === 'new';
    const isFundsFailed = this.fields.funding_status === 'failed';

    let tagBackground = 'purple-light';
    if (isNotificationInvestment) {
      tagBackground = 'secondary-light';
    } else if (isNotificationDocument) {
      tagBackground = 'yellow-light';
    } else if (isNotificationSystem || isNotificationUser) {
      tagBackground = 'default';
    } else if (isNotificationWallet) {
      tagBackground = 'red-light';
    }

    let buttonText = 'More Info';
    if (kycDeclined || isFundsFailed) {
      buttonText = 'Contact Us';
    } else if (accreditationDeclined || accreditationExpired) {
      buttonText = 'Provide info';
    } else if (isStart) {
      buttonText = 'Start Investing';
    } else if (isNotificationInvestment || isNotificationProfile || isNotificationWallet) {
      buttonText = 'See More Details';
    } else if (isNotificationDocument) {
      buttonText = 'Review Document';
    }

    const tagText = isNotificationProfile
      ? 'Investment Profile'
      : isNotificationUser
        ? 'System'
        : capitalizeFirstLetter(this.notification?.type || '');
    const isUnread = this.notification?.status.toLowerCase() === 'unread';

    const destination = selectNotificationDestination(this.notification);

    return {
      ...this.notification,
      isNotificationInvestment,
      isNotificationDocument,
      isNotificationSystem,
      isNotificationWallet,
      isNotificationProfile,
      isNotificationUser,
      kycDeclined,
      accreditationDeclined,
      accreditationExpired,
      isStart,
      isFundsFailed,
      tagBackground,
      buttonText,
      tagText,
      isUnread,
      destination,
      buttonHref: getNotificationDestinationHref(destination),
    };
  }
}
