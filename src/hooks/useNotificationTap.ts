import { useEffect } from 'react';
import { Href, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';

/** Opens the screen a tapped notification points to, including the tap that started the app. */
export const useNotificationTap = (isReady: boolean) => {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!isReady || !response) return;
    Notifications.clearLastNotificationResponse();

    const { screen, params } = (response.notification.request.content.data ?? {}) as {
      screen?: string;
      params?: Record<string, string>;
    };
    if (!screen) return;
    const pathname = `/${screen.replace(/^\/+/, '')}`;
    router.push((params ? { pathname, params } : pathname) as Href);
  }, [isReady, response, router]);
};
