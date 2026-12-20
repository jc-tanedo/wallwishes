'use client';

import React, { useRef } from 'react';
import { Button, useSnackbar } from 'm3-expressive-react';
import { ImagePlus, Trash2 } from 'lucide-react';

export interface LogoUploaderProps {
  kiosk?: boolean;
  kind?: 'logo' | 'background';
  value: string | null;
  onChange: (dataUrl: string | null) => void;
}

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_BYTES = 1_800_000;

export function LogoUploader({ value, onChange, kiosk, kind = 'logo' }: LogoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { show } = useSnackbar();
  const isLogo = kind === 'logo';
  const label = isLogo ? 'Logo' : 'Background';

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      void show(`Please select a PNG, JPEG, or WebP ${kind} image`);
      return;
    }

    if (file.size > MAX_BYTES) {
      void show(`${label} must be smaller than 1.8 MB`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result);
      }
    };
    reader.onerror = () => void show('Could not read the image');
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-3.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFile}
      />

      {value ? (
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 ring-1 ring-black/10">
          <img src={value} alt={`${label} thumbnail`} className="h-full w-full object-contain" />
        </div>
      ) : (
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]">
          <ImagePlus className="h-6 w-6" />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {kiosk ? `Kiosk ${label}` : isLogo ? 'Event Logo (Optional)' : 'Background image'}
        </span>
        <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          PNG, JPEG, or WebP up to 1.8 MB
          {!kiosk && isLogo && ' — shown on Kiosk, Big Screen & exported posters'}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="tonal"
          size="xs"
          onClick={() => inputRef.current?.click()}
        >
          {value ? 'Replace' : `Upload ${label}`}
        </Button>
        {value && (
          <Button
            type="button"
            variant="outlined"
            size="xs"
            onClick={() => onChange(null)}
            startIcon={<Trash2 className="h-3.5 w-3.5" />}
          >
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
