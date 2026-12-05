import type { ThemeMode } from '../types';

export function getSessionThemeStorageKey(sessionId: string): string {
  return `wallwishes-theme-mode:${sessionId}`;
}

export function readSessionThemeOverride(sessionId: string): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(getSessionThemeStorageKey(sessionId));
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}

export function setSessionThemeOverride(sessionId: string, mode: ThemeMode | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getSessionThemeStorageKey(sessionId);
    if (mode === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, mode);
  } catch {
    // The browser may block local storage.
  }
}

export function resolveSessionTheme({
  defaultTheme,
  previousDefaultTheme,
  storedOverride,
}: {
  defaultTheme: ThemeMode;
  previousDefaultTheme: ThemeMode | null;
  storedOverride: ThemeMode | null;
}): { nextMode: ThemeMode; clearOverride: boolean } {
  if (previousDefaultTheme !== null && previousDefaultTheme !== defaultTheme) {
    return { nextMode: defaultTheme, clearOverride: true };
  }
  if (storedOverride === 'light' || storedOverride === 'dark') {
    return { nextMode: storedOverride, clearOverride: false };
  }
  return { nextMode: defaultTheme, clearOverride: false };
}
