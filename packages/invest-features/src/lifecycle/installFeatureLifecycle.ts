import {
  registerFullResetTarget,
  registerLogoutRequestHandler,
  registerProfileResetTarget,
} from '@global-torque/invest-runtime/lifecycle';
import { configureInvestRuntimeAdapters } from '@global-torque/invest-runtime/adapters';
import { useLogoutStore } from '../auth/store/useLogout.ts';
import {
  resetInvestWidgetProvidersForTests,
  setInvestWidgetProviders,
  type InvestWidgetProviders,
} from '@global-torque/invest-widgets/providers';
import { storeToRefs } from 'pinia';
import { useNotifications } from '../notifications/useNotifications.ts';
import {
  NotificationFormatter,
  getNotificationDestinationHref,
  setNotificationDestinationHrefResolver,
  type NotificationDestinationHrefResolver,
} from '../notifications/notificationFormatter.ts';
import VNotificationBadge from '../notifications/components/VNotificationBadge.vue';
import VNotificationSidebar from '../notifications/components/VNotificationSidebar.vue';
import { useAccreditationAlert } from '../accreditation/logic/useAccreditationAlert.ts';
import { useAccreditationStatus } from '../accreditation/store/useAccreditationStatus.ts';
import { useAccreditationModel } from '../accreditation/useAccreditationModel.ts';
import { useKycAlertViewModel } from '../kyc/logic/useKycAlertViewModel.ts';
import { useKycModel } from '../kyc/model/useKycModel.ts';
import { useRepositoryOffer } from '../offers/data/offer.repository.ts';
import { useRepositoryProfiles } from '../profiles/model/profiles.repository.ts';
import { useInvestApplicationContext } from '@global-torque/invest-runtime/application-context';
import { useFilerModel } from '@global-torque/invest-runtime/filer';
import { reportError } from '@global-torque/invest-runtime/error/errorReporting';

let installed = false;

export type InvestmentFeatureLifecycleOptions = {
  /** Builds notification URLs from the host's route registry. Hosts without it use configured links. */
  resolveNotificationHref?: NotificationDestinationHrefResolver;
};

export const installInvestmentFeatureLifecycle = (
  widgetProviders: Partial<InvestWidgetProviders> = {},
  options: InvestmentFeatureLifecycleOptions = {},
) => {
  setNotificationDestinationHrefResolver(options.resolveNotificationHref);
  const notifications = useNotifications();
  const { isSidebarOpen } = storeToRefs(notifications as any) as any;
  setInvestWidgetProviders({
    filer: {
      getCurrentUserId: () => {
        const userId = (useRepositoryProfiles() as any).getUserState.data?.id;
        return Number.isSafeInteger(userId) && Number(userId) > 0 ? Number(userId) : undefined;
      },
      getFilerUrl: () => useInvestApplicationContext().appConfig.urls.api.filer ?? '',
      uploadFile: (file, options) => useFilerModel().uploadFile(file, options),
      reportError,
    },
    accreditation: {
      useAlert: useAccreditationAlert,
      useButton: () => {
        const status = useAccreditationStatus();
        const { data, tagBackground } = storeToRefs(status as any) as any;
        return { data, tagBackground, onClick: status.onClick };
      },
    },
    kyc: {
      useAlert: useKycAlertViewModel,
    },
    notifications: {
      useSidebar: () => ({
        BadgeComponent: VNotificationBadge,
        SidebarComponent: VNotificationSidebar,
        loadData: notifications.loadData,
        onSidebarToggle: notifications.onSidebarToggle,
        isSidebarOpen,
      }),
    },
    ...widgetProviders,
  } as InvestWidgetProviders);

  configureInvestRuntimeAdapters({
    accreditation: {
      getModel: () => useAccreditationModel() as any,
    },
    kyc: {
      getModel: () => useKycModel() as any,
    },
    offer: {
      getModel: () => useRepositoryOffer() as any,
    },
    notifications: {
      updateNotificationsData: notifications.updateNotificationsData,
      refreshNotifications: async () => { await notifications.loadAll(); },
      formatNotificationHref: notification => new NotificationFormatter(notification as never).format().buttonHref,
      fallbackHref: () => getNotificationDestinationHref({ name: 'notifications' }),
    },
  });

  if (installed) {
    return;
  }

  registerFullResetTarget('notifications', () => notifications.resetAll());
  registerProfileResetTarget('accreditation', () => useAccreditationModel().resetAll());
  registerProfileResetTarget('kyc', () => useKycModel().resetAll());
  registerFullResetTarget('offers', () => useRepositoryOffer().resetAll());
  registerLogoutRequestHandler('auth-logout', async (options) => {
    await useLogoutStore().logoutHandler(options);
  });

  installed = true;
};

export const resetInvestmentFeatureLifecycleForTests = () => {
  installed = false;
  setNotificationDestinationHrefResolver(undefined);
  resetInvestWidgetProvidersForTests();
};
