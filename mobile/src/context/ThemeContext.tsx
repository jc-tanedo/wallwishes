import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import type { ThemeMode } from '@wallwishes/types';
import { buildM3Palette, DEFAULT_M3_SEED_COLOR, normalizeSeedColor, type M3Palette } from '@/lib/m3-theme';
import { createExpoKeyValueStore } from '@/lib/storage-adapters';

export type ThemePreference = 'system' | ThemeMode;

const THEME_PREF_KEY = 'wallwishes:mobile-theme-pref:v1';
const kvStore = createExpoKeyValueStore();

export const FONTS = {
  brandSemiBold: 'PlusJakartaSans_600SemiBold',
  brandBold: 'PlusJakartaSans_700Bold',
  brandExtraBold: 'PlusJakartaSans_800ExtraBold',
  bodyRegular: 'Roboto_400Regular',
  bodyMedium: 'Roboto_500Medium',
  bodyBold: 'Roboto_700Bold',
} as const;

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedMode: ThemeMode;
  seedColor: string;
  palette: M3Palette;
  setPreference: (next: ThemePreference) => void;
  cyclePreference: () => void;
  setSeedColor: (hex: string) => void;
  resetSeedColor: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [seedColor, setSeedColorState] = useState<string>(DEFAULT_M3_SEED_COLOR);

  useEffect(() => {
    let active = true;
    void kvStore.getItem(THEME_PREF_KEY).then((stored) => {
      if (!active) return;
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        setPreferenceState(stored);
      }
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void kvStore.setItem(THEME_PREF_KEY, next).catch(() => {});
  }, []);

  const cyclePreference = useCallback(() => {
    setPreferenceState((prev) => {
      const order: ThemePreference[] = ['system', 'light', 'dark'];
      const next = order[(order.indexOf(prev) + 1) % order.length];
      void kvStore.setItem(THEME_PREF_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const setSeedColor = useCallback((hex: string) => {
    setSeedColorState(normalizeSeedColor(hex));
  }, []);

  const resetSeedColor = useCallback(() => {
    setSeedColorState(DEFAULT_M3_SEED_COLOR);
  }, []);

  const resolvedMode: ThemeMode =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const palette = useMemo(
    () => buildM3Palette(seedColor, resolvedMode),
    [seedColor, resolvedMode]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedMode,
      seedColor,
      palette,
      setPreference,
      cyclePreference,
      setSeedColor,
      resetSeedColor,
    }),
    [preference, resolvedMode, seedColor, palette, setPreference, cyclePreference, setSeedColor, resetSeedColor]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }
  return ctx;
}
