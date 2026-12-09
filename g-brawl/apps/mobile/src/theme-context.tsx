import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { ThemeMode } from '@/src/theme';

const THEME_KEY = 'gbrawl.theme';
type ThemeContextValue = { mode: ThemeMode; ready: boolean; toggleTheme(): void };
const ThemeContext = createContext<ThemeContextValue | null>(null);

async function readTheme(): Promise<ThemeMode | null> {
  const value = Platform.OS === 'web'
    ? (typeof localStorage === 'undefined' ? null : localStorage.getItem(THEME_KEY))
    : await SecureStore.getItemAsync(THEME_KEY);
  return value === 'dark' || value === 'light' ? value : null;
}

async function saveTheme(mode: ThemeMode) {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, mode);
    return;
  }
  await SecureStore.setItemAsync(THEME_KEY, mode);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void readTheme().then((saved) => { if (active && saved) setMode(saved); })
      .catch(() => undefined).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const toggleTheme = useCallback(() => {
    const next = mode === 'light' ? 'dark' : 'light';
    setMode(next);
    void saveTheme(next).catch(() => undefined);
  }, [mode]);
  const value = useMemo(() => ({ mode, ready, toggleTheme }), [mode, ready, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useAppTheme must be used inside ThemeProvider');
  return value;
}
