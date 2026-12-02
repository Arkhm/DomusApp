import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import { secureStorage } from './secureStorage';
import {
  getPushSkipReason,
  isPushPermissionGranted,
  resolvePushProjectId,
} from '../utils/pushRegistration';

const PUSH_TOKEN_STORAGE_KEY = 'domusapp.pushToken';
let cachedPushToken: string | null = null;

function devInfo(message: string): void {
  if (__DEV__) console.info(`[push] ${message}`);
}

export async function registerPushToken(): Promise<string | null> {
  try {
    const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
    const projectId = resolvePushProjectId(extra?.eas?.projectId, Constants.easConfig?.projectId);
    const skipReason = getPushSkipReason({
      isDevice: Device.isDevice,
      platform: Platform.OS,
      projectId,
    });

    if (skipReason) {
      devInfo(`Registro ignorado (${skipReason}).`);
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Padrão',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const currentPermission = await Notifications.getPermissionsAsync();
    let finalStatus = currentPermission.status;
    if (!isPushPermissionGranted(finalStatus)) {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (!isPushPermissionGranted(finalStatus)) {
      devInfo('Registro ignorado (permissão não concedida).');
      return null;
    }

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId! });
    if (!token) return null;

    const platform = Platform.OS as 'android' | 'ios';
    await api.post('/notifications/push-token', { token, platform });
    cachedPushToken = token;
    await secureStorage.set(PUSH_TOKEN_STORAGE_KEY, token);
    return token;
  } catch {
    // Registro de push é best-effort: nunca bloqueia login ou restauração de sessão.
    return null;
  }
}

export async function unregisterPushToken(): Promise<void> {
  try {
    const token = cachedPushToken ?? (await secureStorage.get(PUSH_TOKEN_STORAGE_KEY));
    if (token) {
      await api.delete('/notifications/push-token', { data: { token } });
    }
  } catch {
    // Remoção best-effort: erros são silenciados para não travar o logout.
  } finally {
    cachedPushToken = null;
    await secureStorage.remove(PUSH_TOKEN_STORAGE_KEY);
  }
}
