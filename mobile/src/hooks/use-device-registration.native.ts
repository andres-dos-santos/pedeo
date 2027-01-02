import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import {
  checkNotifications,
  requestNotifications,
  RESULTS,
} from 'react-native-permissions';

import { type DeviceRegistration, usersModel } from '@/models/users';
import { HttpError } from '@/services';

const installationKey = 'pedeo.device.installation';
const permissionKey = 'pedeo.device.notifications.asked';

async function readDevice(): Promise<
  Omit<DeviceRegistration, 'notificationToken'>
> {
  let installationId = await SecureStore.getItemAsync(installationKey);
  if (!installationId) {
    installationId = randomUUID();
    await SecureStore.setItemAsync(installationKey, installationId, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  let { status } = await checkNotifications();
  if (
    status === RESULTS.DENIED &&
    (Platform.OS === 'ios' || !(await SecureStore.getItemAsync(permissionKey)))
  ) {
    ({ status } = await requestNotifications(['alert', 'badge', 'sound']));
    if (Platform.OS === 'android')
      await SecureStore.setItemAsync(permissionKey, '1');
  }
  const granted = status === RESULTS.GRANTED || status === RESULTS.LIMITED;
  return {
    installationId,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    brand: Device.brand,
    model: Device.modelName,
    osVersion: Device.osVersion,
    appVersion: Constants.expoConfig?.version ?? null,
    notificationPermission: granted ? 'granted' : 'denied',
  };
}

// A screen remount while the system prompt is open must share the pending decision.
let reading: ReturnType<typeof readDevice> | undefined;
function currentDevice() {
  reading ??= readDevice().finally(() => {
    reading = undefined;
  });
  return reading;
}

async function readPushToken(
  fcm: typeof import('@react-native-firebase/messaging'),
) {
  const messaging = fcm.getMessaging();
  async function read() {
    if (
      Platform.OS === 'ios' &&
      !fcm.isDeviceRegisteredForRemoteMessages(messaging)
    ) {
      await fcm.registerDeviceForRemoteMessages(messaging);
    }
    return fcm.getToken(messaging);
  }
  // A pending native registration must not delay later permission changes indefinitely.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('FCM registration timed out')),
      15000,
    );
  });
  try {
    return await Promise.race([read(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function useDeviceRegistration(accessToken?: string) {
  useEffect(() => {
    if (!accessToken) return;
    const registerDevice = usersModel.registerDevice.bind(
      usersModel,
      accessToken,
    );
    let active = true;
    let running = false;
    let queued = false;
    let savedProfile: string | undefined;
    let savedToken: string | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = 2000;
    let lastFailure: unknown;
    let unsubscribeToken: (() => void) | undefined;

    async function sync() {
      if (!active || AppState.currentState === 'background') return;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      clearTimeout(retry);
      let needsRetry = false;
      try {
        const profile = await currentDevice();
        if (!active) return;
        const snapshot = JSON.stringify(profile);
        if (snapshot !== savedProfile) {
          // Persist the OS decision before waiting for an APNs/FCM connection.
          await registerDevice({ ...profile, notificationToken: null });
          savedProfile = snapshot;
          savedToken = null;
          if (!active) return;
        }
        if (profile.notificationPermission === 'granted') {
          const fcm = await import('@react-native-firebase/messaging');
          if (!active) return;
          unsubscribeToken ??= fcm.onTokenRefresh(
            fcm.getMessaging(),
            () => void sync(),
          );
          const notificationToken = await readPushToken(fcm);
          if (active && notificationToken !== savedToken) {
            await registerDevice({ ...profile, notificationToken });
            savedToken = notificationToken;
          }
        } else {
          unsubscribeToken?.();
          unsubscribeToken = undefined;
        }
      } catch (error) {
        if (__DEV__) {
          const code =
            error instanceof HttpError
              ? (error.status ?? 'network')
              : error instanceof Error && 'code' in error
                ? error.code
                : 'native';
          if (code !== lastFailure)
            console.warn('Falha ao registrar o aparelho:', code);
          lastFailure = code;
        }
        needsRetry = !(
          error instanceof HttpError &&
          error.status &&
          error.status < 500
        );
      } finally {
        running = false;
        if (active && queued) {
          queued = false;
          void sync();
        } else if (active && needsRetry) {
          retry = setTimeout(sync, delay);
          delay = Math.min(delay * 2, 60000);
        } else {
          delay = 2000;
        }
      }
    }
    void sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync();
    });
    return () => {
      active = false;
      clearTimeout(retry);
      unsubscribeToken?.();
      subscription.remove();
    };
  }, [accessToken]);
}
