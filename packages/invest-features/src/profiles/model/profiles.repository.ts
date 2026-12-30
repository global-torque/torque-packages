import { ref, computed } from 'vue';
import { acceptHMRUpdate, defineStore } from 'pinia';
import { createInvestDataApiClient } from '@global-torque/invest-data/service/dataClientConfig';
import {
  applyOfflineHydrationMeta,
  createRepositoryStates,
  invalidateActionState,
  withActionState,
  type OptionsStateData,
} from '@global-torque/invest-runtime/repository/action-state';
import {
  IProfileData, IUser, IProfileIndividual, ISchema,
  IProfileFormatted,
} from '@global-torque/domain-types/profilesTypes';
import { UserFormatter } from './formatter/user.formatter.ts';
import { IUserFormatted } from '@global-torque/domain-types/profilesTypes';
import { INotification } from '@global-torque/domain-types/notificationsTypes';
import { ProfileFormatter } from './formatter/profiles.formatter.ts';
import { createFormatterCache } from '@global-torque/invest-core/repository/formatterCache';
import { LOAD_TIMEOUT_MS, createLoadQueue } from '../../loadQueue.ts';

type ProfilesStates = {
  setProfileByIdState: IProfileIndividual;
  getProfileByIdState: IProfileFormatted;
  getProfileByIdOptionsState: IProfileIndividual;
  setProfileState: IProfileData;
  getUserState: IUserFormatted;
  setUserState: IProfileData;
  setUserOptionsState: OptionsStateData;
  updateUserDataState: OptionsStateData;
  getProfileOptionsState: ISchema;
};

type GetUserOptions = {
  authoritative?: boolean;
  background?: boolean;
  preserveDataOnError?: boolean;
};

// Record fields that the backend sends and the shared profile type does not name.
type ProfileRecord = IProfileIndividual & {
  name?: string;
  created_at?: string;
  updated_at?: string;
  updated_by?: string;
};

export const useRepositoryProfiles = defineStore('repository-profiles', () => {
  const apiClient = createInvestDataApiClient('user');
  const profileCache = createFormatterCache<ProfileRecord, IProfileFormatted>({
    getKey: (profile) => Number(profile.id) || 0,
    getSignature: (profile) => [
      profile.updated_at ?? '',
      profile.type ?? '',
      profile.name ?? '',
      profile.kyc_id ?? '',
      profile.accreditation_id ?? '',
      profile.kyc_status ?? '',
      profile.accreditation_status ?? '',
      profile.kyc_at ?? '',
      profile.accreditation_at ?? '',
      profile.created_at ?? '',
      profile.updated_by ?? '',
      profile.wallet?.id ?? '',
      profile.wallet?.status ?? '',
      JSON.stringify(profile.data ?? {}),
    ].join('|'),
    format: (profile) => new ProfileFormatter(profile).format(),
  });
  const userCache = createFormatterCache<IUser, IUserFormatted>({
    getKey: (user) => Number(user.id) || 0,
    getSignature: (user) => [
      user.first_name ?? '',
      user.last_name ?? '',
      user.phone ?? '',
      user.created_at ?? '',
      user.updated_at ?? '',
      user.image_link_id ?? '',
      user.profiles?.length ?? 0,
      (user.profiles ?? [])
        .map((profile: ProfileRecord) => `${profile?.id ?? ''}:${profile?.updated_at ?? ''}`)
        .join(';'),
    ].join('|'),
    format: (user) => new UserFormatter(user, (profile) => profileCache.format(profile)).format(),
  });

  const profileOptions = ref<ISchema>();
  let currentProfileRequestId = 0;
  let currentProfileOptionsRequestId = 0;
  const userQueue = createLoadQueue<IUserFormatted>();
  // The first read of a session while it runs. Callers that start together on page load share it.
  let firstUserRead: Promise<IUserFormatted> | null = null;
  // Grows on every user or profile write.
  let userWrites = 0;
  // Grows on every reset, so work from an earlier session can tell that it is late.
  let session = 0;

  const {
    setProfileByIdState,
    getProfileByIdState,
    getProfileByIdOptionsState,
    setProfileState,
    getUserState,
    setUserState,
    setUserOptionsState,
    updateUserDataState,
    getProfileOptionsState,
    resetAll: resetActionStates,
  } = createRepositoryStates<ProfilesStates>({
    setProfileByIdState: undefined,
    getProfileByIdState: undefined,
    getProfileByIdOptionsState: undefined,
    setProfileState: undefined,
    getUserState: undefined,
    setUserState: undefined,
    setUserOptionsState: undefined,
    updateUserDataState: undefined,
    getProfileOptionsState: undefined,
  });

  // Computed
  const formattedProfileData = computed(() => setProfileState.value.data);

  // Actions
  const getProfileOptions = async (type: string) =>
    withActionState(getProfileOptionsState, async () => {
      const response = await apiClient.options<ISchema>(`/auth/profile/${type}`);
      const data = response.data;
      if (data?.definitions?.RegCF) {
        delete data.definitions.RegCF?.required;
      }
      return data;
    });

  /**
   * Sends a write to the user. A read that started before the write ended may be old, so nobody
   * may be answered with it. This runs before the action state changes, because watchers of that
   * state read the user. A write from before a reset leaves the reads of the next session alone.
   */
  const changeUser = async <T>(write: () => Promise<T>): Promise<T> => {
    const startedIn = session;
    try {
      return await write();
    } finally {
      if (startedIn === session) userWrites += 1;
    }
  };

  const setProfile = async (data: IProfileData, type: string) =>
    withActionState(setProfileState, () => changeUser(async () => {
      const response = await apiClient.post<IProfileData>(`/auth/profile/${type}`, data);
      return response.data;
    }));

  const getProfileById = async (type: string, id: string | number) => {
    // Increment request ID to track this request
    const requestId = ++currentProfileRequestId;
    
    try {
      getProfileByIdState.value.loading = true;
      getProfileByIdState.value.error = null;
      const response = await apiClient.get<IProfileIndividual>(`/auth/profile/${type}/${id}`);
      
      // Only apply the response if this is still the latest request
      // This prevents stale responses from overwriting current profile data
      if (requestId === currentProfileRequestId) {
        getProfileByIdState.value.data = profileCache.format(response.data as IProfileIndividual);
        applyOfflineHydrationMeta(getProfileByIdState, response.headers);
      }
      
      return getProfileByIdState.value.data;
    } catch (err) {
      // Only apply error if this is still the latest request
      if (requestId === currentProfileRequestId) {
        getProfileByIdState.value.error = err as Error;
        getProfileByIdState.value.data = undefined;
      }
      throw err;
    } finally {
      // Only update loading state if this is still the latest request
      if (requestId === currentProfileRequestId) {
        getProfileByIdState.value.loading = false;
      }
    }
  };

  const getProfileByIdOptions = async (type: string, id: string | number) => {
    // Increment request ID to track this request
    const requestId = ++currentProfileOptionsRequestId;
    
    try {
      getProfileByIdOptionsState.value.loading = true;
      getProfileByIdOptionsState.value.error = null;
      const response = await apiClient.options<IProfileIndividual>(`/auth/profile/${type}/${id}`);
      
      // Only apply the response if this is still the latest request
      if (requestId === currentProfileOptionsRequestId) {
        getProfileByIdOptionsState.value.data = response.data;
      }
      
      return getProfileByIdOptionsState.value.data;
    } catch (err) {
      // Only apply error if this is still the latest request
      if (requestId === currentProfileOptionsRequestId) {
        getProfileByIdOptionsState.value.error = err as Error;
        getProfileByIdOptionsState.value.data = undefined;
      }
      throw err;
    } finally {
      // Only update loading state if this is still the latest request
      if (requestId === currentProfileOptionsRequestId) {
        getProfileByIdOptionsState.value.loading = false;
      }
    }
  };

  const setProfileById = async (data: IProfileData, type: string, id: string | number) =>
    withActionState(setProfileByIdState, () => changeUser(async () => {
      const response = await apiClient.patch<IProfileIndividual>(`/auth/profile/${type}/${id}`, data);
      return response.data;
    }));

  /** Sends the request again when a write ends during it, because that answer is from before the write. */
  const requestUser = async (options: GetUserOptions, isCurrent: () => boolean) => {
    for (;;) {
      const writes = userWrites;
      const [result] = await Promise.allSettled([apiClient.get<IUser>('/auth/user', {
        timeoutMs: LOAD_TIMEOUT_MS,
        ...(options.authoritative && {
          params: { refresh: Date.now() },
          cache: 'no-store' as const,
          offlineFallback: false,
          retry: 0,
        }),
      })]);
      if (isCurrent() && writes !== userWrites) continue;
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    }
  };

  const readUser = async (options: GetUserOptions, isCurrent: () => boolean): Promise<IUserFormatted> => {
    if (!isCurrent()) throw new Error('The session ended before the user was read');
    if (!options.background || !getUserState.value.data) getUserState.value.loading = true;
    getUserState.value.error = null;
    try {
      const response = await requestUser(options, isCurrent);
      const user = response.data as IUser;
      if (!isCurrent()) {
        // The caches belong to the next session.
        return new UserFormatter(user, profile => new ProfileFormatter(profile).format()).format();
      }
      firstUserRead = null;
      const formatted = userCache.format(user);
      profileCache.prune((user.profiles ?? []).filter(profile => Boolean(profile && typeof profile === 'object')));
      getUserState.value.data = formatted;
      applyOfflineHydrationMeta(getUserState, response.headers);
      return formatted;
    } catch (error) {
      if (isCurrent()) {
        // Watchers of the error can retry at once, so they must not join the read that just failed.
        firstUserRead = null;
        getUserState.value.error = error as Error;
        if (!options.preserveDataOnError) getUserState.value.data = undefined;
      }
      throw error;
    } finally {
      if (isCurrent()) getUserState.value.loading = false;
    }
  };

  /**
   * Loads the signed-in user. Only one read runs at a time.
   *
   * - Plain reads that start before any user data exists join the running one, so a page load fetches once.
   * - Any other read during a running one starts after it, because the caller may have changed the user.
   *   Reads with the same options that wait share one request.
   * - A write during a read makes that read fetch again, so nobody gets the user from before the write.
   * - A read from before a reset writes nothing. If it still waits then, it fails without a request.
   */
  const getUser = (options: GetUserOptions = {}): Promise<IUserFormatted> => {
    const isFirstRead = !options.authoritative && !options.background && !getUserState.value.data;
    if (isFirstRead && firstUserRead) return firstUserRead;
    const startedIn = session;
    const answer = userQueue.request(JSON.stringify(options), () => readUser(options, () => startedIn === session));
    if (isFirstRead) firstUserRead = answer;
    return answer;
  };

  const setOptimisticUserImageId = (imageLinkId: number) => {
    if (!getUserState.value.data) return;
    getUserState.value.data = {
      ...getUserState.value.data,
      image_link_id: imageLinkId,
    };
  };

  const setUser = async (data: IProfileData) =>
    withActionState(setUserState, () => changeUser(async () => {
      const response = await apiClient.patch<IProfileData>('/auth/user', data);
      return response.data;
    }));

  const setUserOptions = async () =>
    withActionState(setUserOptionsState, async () => {
      const response = await apiClient.options('/auth/user');
      return response.data;
    });

  const updateUserData = async (body: Record<string, unknown>) =>
    withActionState(updateUserDataState, () => changeUser(async () => {
      const response = await apiClient.patch('/auth/user', body, {
        headers: {
          'Content-Type': 'application/json',
          accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      return response.data;
    }));

  const updateNotificationData = (notification: INotification) => {
    if (!notification?.data?.fields) return;
    const objectId = notification.data.fields?.object_id;
    const fields = notification.data.fields;
    // Update in user profiles list if present
    const userData = getUserState.value.data;
    if (userData?.profiles && objectId !== undefined) {
      const profileIndex = userData.profiles.findIndex((item: { id: number }) => item.id === objectId);
      if (profileIndex >= 0 && fields) {
        const updated = { ...userData.profiles[profileIndex], ...fields };
        const formatted = profileCache.format(updated as IProfileIndividual);
        const newProfiles = userData.profiles.map((p, i) => (i === profileIndex ? formatted : p));
        getUserState.value.data = { ...userData, profiles: newProfiles };
      }
    }
    // Update in currently loaded profile if it matches
    const currentProfile = getProfileByIdState.value?.data;
    if (currentProfile && currentProfile.id === objectId && fields) {
      const updated = { ...currentProfile, ...fields } as IProfileIndividual;
      getProfileByIdState.value.data = profileCache.format(updated);
    }
  };

  /**
   * Reset only profile-specific data (not user/profiles list data)
   * This is used when switching profiles to clear stale profile data
   * while preserving the profiles list
   */
  const resetProfileData = () => {
    // Increment request IDs to invalidate any in-flight requests
    // This ensures stale responses are ignored
    currentProfileRequestId++;
    currentProfileOptionsRequestId++;
    
    invalidateActionState(setProfileByIdState);
    invalidateActionState(setProfileState);

    // Reset only profile-specific states, NOT getUserState which contains the profiles list
    setProfileByIdState.value = { loading: false, error: null, data: undefined };
    getProfileByIdState.value = { loading: false, error: null, data: undefined };
    getProfileByIdOptionsState.value = { loading: false, error: null, data: undefined };
    setProfileState.value = { loading: false, error: null, data: undefined };
    // Note: getUserState is NOT reset as it contains the profiles list which is shared across profiles
  };

  const resetAll = () => {
    session += 1;
    userQueue.reset();
    firstUserRead = null;
    profileCache.clear();
    userCache.clear();
    resetActionStates();
  };

  return {
    // State
    profileOptions,
    // Action states
    setProfileByIdState,
    getProfileByIdState,
    getProfileByIdOptionsState,
    setProfileState,
    getUserState,
    setUserState,
    setUserOptionsState,
    updateUserDataState,
    getProfileOptionsState,
    formattedProfileData,
    // Actions
    getProfileOptions,
    setProfile,
    getProfileById,
    getProfileByIdOptions,
    setProfileById,
    getUser,
    setUser,
    setUserOptions,
    updateUserData,
    setOptimisticUserImageId,
    resetAll,
    resetProfileData,
    updateNotificationData,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useRepositoryProfiles, import.meta.hot));
}
