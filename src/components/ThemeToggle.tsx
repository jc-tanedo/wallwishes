'use client';

import React from 'react';
import { IconButton, Tooltip } from 'm3-expressive-react';
import { Moon, Sun } from 'lucide-react';
import { useAppTheme } from './AppThemeProvider';

export function ThemeToggle({
  variant = 'tonal',
  size = 'sm',
  storageKey,
  onChange,
}: {
  variant?: 'standard' | 'filled' | 'tonal' | 'outlined';
  size?: 'xs' | 'sm' | 'md';
  storageKey?: string;
  onChange?: (mode: 'light' | 'dark') => void;
}) {
  const { mode, setMode, toggleMode } = useAppTheme();
  const label = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  const handleToggle = () => {
    const nextMode = mode === 'light' ? 'dark' : 'light';
    if (onChange) {
      onChange(nextMode);
      return;
    }
    if (!storageKey) {
      toggleMode();
      return;
    }
    setMode(nextMode, false);
    try {
      window.localStorage.setItem(storageKey, nextMode);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <Tooltip text={label}>
      <IconButton
        variant={variant}
        size={size}
        aria-label={label}
        onClick={handleToggle}
        icon={mode === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      />
    </Tooltip>
  );
}
