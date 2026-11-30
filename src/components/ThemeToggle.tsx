'use client';

import React from 'react';
import { IconButton, Tooltip } from 'm3-expressive-react';
import { Moon, Sun } from 'lucide-react';
import { useAppTheme } from './AppThemeProvider';

export function ThemeToggle({
  variant = 'tonal',
  size = 'sm',
}: {
  variant?: 'standard' | 'filled' | 'tonal' | 'outlined';
  size?: 'xs' | 'sm' | 'md';
}) {
  const { mode, toggleMode } = useAppTheme();
  const label = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <Tooltip text={label}>
      <IconButton
        variant={variant}
        size={size}
        aria-label={label}
        onClick={toggleMode}
        icon={mode === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      />
    </Tooltip>
  );
}
