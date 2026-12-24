import { useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../contexts/AuthContext';
import { toApiFailure } from '../services/api';
import { resolveNotificationTarget } from '../services/notificationService';
import { navigateToNotificationTarget } from '../navigation/notificationNavigation';
import { parsePushData } from '../utils/pushTarget';
import type { RootStackParamList } from '../types';

// Na web o expo-notifications não oferece getLastNotificationResponse; evita erro de plataforma.
const useLastNotificationResponseForPlatform: () => Notifications.NotificationResponse | null | undefined =
  Platform.OS === 'web'
    ? () => null
    : Notifications.useLastNotificationResponse;

export function usePushNotificationOpen(
  navigationRef: NavigationContainerRefWithCurrent<RootStackParamList>,
  isNavigationReady: boolean,
): void {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const unitId = user?.unitId ?? null;
  const response = useLastNotificationResponseForPlatform();
  const handledIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

    const identifier = response.notification.request.identifier;
    if (handledIdRef.current === identifier) return;

    const source = parsePushData(response.notification.request.content.data);
    if (!source) {
      handledIdRef.current = identifier;
      return;
    }

    if (!userId || !isNavigationReady) return;

    handledIdRef.current = identifier;
    let cancelled = false;

    void (async () => {
      try {
        const target = await resolveNotificationTarget(source, unitId);
        if (!cancelled && navigationRef.isReady()) {
          navigateToNotificationTarget(navigationRef, target);
        }
      } catch (error) {
        if (!cancelled) {
          const failure = toApiFailure(error, 'Este conteúdo não está mais disponível para você.');
          Alert.alert('Não foi possível abrir a notificação', failure.message);
        }
      } finally {
        await Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [response, userId, unitId, isNavigationReady, navigationRef]);
}
