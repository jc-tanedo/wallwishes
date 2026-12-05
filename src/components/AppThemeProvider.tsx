'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  SnackbarProvider,
  ThemeProvider,
  generateColorScheme,
  schemeToCssVars,
} from 'm3-expressive-react';
import type { ThemeMode } from '@/lib/types';

export const DEFAULT_SEED_COLOR = '#4A3B8C';
const MODE_STORAGE_KEY = 'wallwishes-theme-mode';

type ScreenTheme = { mode: ThemeMode; seedColor: string };

interface AppThemeContextValue {
  setScreenTheme: (theme: ScreenTheme) => () => void;
  mode: ThemeMode;
  setMode: (mode: ThemeMode, persist?: boolean) => void;
  toggleMode: () => void;
  seedColor: string;
  setSeedColor: (color: string) => void;
  resetTheme: () => void;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [savedMode, setModeState] = useState<ThemeMode>('light');
  const [savedSeed, setSeedColor] = useState<string>(DEFAULT_SEED_COLOR);

  const [screenTheme, setScreenThemeState] = useState<ScreenTheme | null>(null);
  const setScreenTheme = useCallback((theme: ScreenTheme) => {
    setScreenThemeState(theme);
    return () => setScreenThemeState((current) => current === theme ? null : current);
  }, []);
  const mode = screenTheme?.mode ?? savedMode;
  const seedColor = screenTheme?.seedColor ?? savedSeed;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        setModeState(saved);
      } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        setModeState('dark');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setMode = useCallback((nextMode: ThemeMode, persist = true) => {
    setModeState(nextMode);
    if (persist) {
      try {
        window.localStorage.setItem(MODE_STORAGE_KEY, nextMode);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === 'light' ? 'dark' : 'light', true);
  }, [mode, setMode]);

  const resetTheme = useCallback(() => {
    setSeedColor(DEFAULT_SEED_COLOR);
  }, []);

  useEffect(() => {
    try {
      const scheme = generateColorScheme({
        seedColor,
        mode,
        variant: 'expressive',
      });
      const vars = schemeToCssVars(scheme);
      const rootStyle = document.documentElement.style;
      for (const [key, val] of Object.entries(vars)) {
        rootStyle.setProperty(key, val);
      }
      document.documentElement.dataset.theme = mode;
      rootStyle.colorScheme = mode;
    } catch {
      // Ignore invalid intermediate hex color edits
    }
  }, [seedColor, mode]);

  const safeSeed = /^#[0-9a-fA-F]{6}$/.test(seedColor)
    ? seedColor
    : DEFAULT_SEED_COLOR;

  const value = useMemo<AppThemeContextValue>(
    () => ({
      mode,
      setScreenTheme,
      setMode,
      toggleMode,
      seedColor: safeSeed,
      setSeedColor,
      resetTheme,
    }),
    [mode, setScreenTheme, setMode, toggleMode, safeSeed, resetTheme]
  );

  return (
    <AppThemeContext.Provider value={value}>
      <ThemeProvider
        seedColor={safeSeed}
        mode={mode}
        variant="expressive"
        motionScheme="expressive"
        className="min-h-screen bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] transition-colors duration-300"
      >
        <SnackbarProvider>{children}</SnackbarProvider>
      </ThemeProvider>
    </AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }
  return ctx;
}
