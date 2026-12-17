import { useGlobalSearchParams } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { palettes, type Palette, type Scheme } from './tokens';

type LabTheme = { scheme: Scheme; c: Palette };

export const LabThemeContext = createContext<LabTheme>({ scheme: 'light', c: palettes.light });

// The native app is locked to light (app config userInterfaceStyle), so useColorScheme() is
// always 'light' today. `?theme=dark|light|system` overrides it for the whole lab and sticks
// across lab tab switches until another theme param arrives.
let stickyOverride: Scheme | null = null;

function parseTheme(value: unknown): Scheme | 'system' | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  if (v === 'dark' || v === 'light' || v === 'system') return v;
  return undefined;
}

export function LabThemeProvider({ children }: { children: ReactNode }) {
  const params = useGlobalSearchParams<{ theme?: string }>();
  const system: Scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const fromParam = parseTheme(params.theme);
  const [override, setOverride] = useState<Scheme | null>(stickyOverride);

  useEffect(() => {
    if (!fromParam) return;
    const next = fromParam === 'system' ? null : fromParam;
    stickyOverride = next;
    setOverride(next);
  }, [fromParam]);

  const scheme: Scheme = fromParam
    ? fromParam === 'system'
      ? system
      : fromParam
    : (override ?? system);

  return (
    <LabThemeContext.Provider value={{ scheme, c: palettes[scheme] }}>
      {children}
    </LabThemeContext.Provider>
  );
}

export function useLab() {
  return useContext(LabThemeContext);
}
