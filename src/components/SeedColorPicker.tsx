'use client';

import React from 'react';
import { Check, Palette } from 'lucide-react';
import { SEED_COLOR_PRESETS } from '@/lib/types';

export interface SeedColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

export function SeedColorPicker({ value, onChange }: SeedColorPickerProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        <Palette className="h-4 w-4 text-[var(--md-sys-color-primary)]" />
        <span>Material 3 Expressive Seed Color</span>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {SEED_COLOR_PRESETS.map((preset) => {
          const active = value.toLowerCase() === preset.hex.toLowerCase();
          return (
            <button
              key={preset.hex}
              type="button"
              onClick={() => onChange(preset.hex)}
              title={preset.name}
              className={[
                'group flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                active
                  ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] shadow-sm'
                  : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]',
              ].join(' ')}
            >
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: preset.hex }}
              >
                {active && <Check className="h-2.5 w-2.5 text-white" />}
              </span>
              <span>{preset.name}</span>
            </button>
          );
        })}

        <label className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]">
          <input
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#4A3B8C'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="h-4 w-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
            aria-label="Custom seed color"
          />
          <span className="font-mono">{value.toUpperCase()}</span>
        </label>
      </div>
    </div>
  );
}
