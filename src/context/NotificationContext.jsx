import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync } from '../utils/registerForPushNotificationsAsync';

const NotificationContext = createContext(undefined);

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};

export const NotificationProvider = ({ children }) => {
  const [expoPushToken, setExpoPushToken] = useState(null);
  const [notification, setNotification] = useState(null);
  const [error, setError] = useState(null);

  const notificationListener = useRef();
  const expoPushTokenRef = useRef(null);
  const askedThisLaunchRef = useRef(false);

  useEffect(() => {
    const register = (ask) => {
      if (ask) askedThisLaunchRef.current = true;
      registerForPushNotificationsAsync({ ask }).then(
        (token) => {
          expoPushTokenRef.current = token;
          setExpoPushToken(token);
          setError(null);
        },
        (error) => setError(error)
      );
    };

    if (AppState.currentState === 'active') {
      register(true);
    }

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !expoPushTokenRef.current) {
        register(!askedThisLaunchRef.current);
      }
    });

    notificationListener.current = Notifications.addNotificationReceivedListener((notification) => {
      setNotification(notification);
    });

    return () => {
      appStateSubscription.remove();
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
    };
  }, []);

  return (
    <NotificationContext.Provider value={{ expoPushToken, notification, error }}>
      {children}
    </NotificationContext.Provider>
  );
};
