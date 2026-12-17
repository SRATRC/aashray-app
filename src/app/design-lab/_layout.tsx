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
  // The worktree has no .env, so unrelated API calls elsewhere raise LogBox toasts.
  // Hide them only while lab screens are mounted.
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
