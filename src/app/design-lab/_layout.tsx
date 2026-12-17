import { Redirect, Stack } from 'expo-router';
import { useEffect } from 'react';
import { LogBox } from 'react-native';
import { SystemBars } from 'react-native-edge-to-edge';

import { LabThemeProvider, useLab } from '@/src/design-lab/theme';

function LabStack() {
  const { c, scheme } = useLab();
  return (
    <>
      <SystemBars style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
    </>
  );
}

export default function DesignLabLayout() {
  // In a dev build the app's own background work (push sign-up on a simulator, API calls with
  // no .env) raises LogBox toasts over the mock screens. Hide the toasts only while lab screens
  // are mounted; every message still prints in the Metro terminal.
  useEffect(() => {
    LogBox.ignoreAllLogs(true);
    return () => LogBox.ignoreAllLogs(false);
  }, []);
  // Mock screens only: a release build must never show them, whatever link asks for them.
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <LabThemeProvider>
      <LabStack />
    </LabThemeProvider>
  );
}
