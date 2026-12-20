'use client';

import type { Dispatch, SetStateAction } from 'react';
import { TextField } from 'm3-expressive-react';
import { kioskColorOptions, kioskTextOptions, wallColorOptions } from '@/lib/branding';
import { getWallStyleOption, type EngagementConfig, type KioskConfig } from '@/lib/types';
import { LogoUploader } from './LogoUploader';

function ColorFields<Key extends string>({ options, config, update }: {
  options: readonly (readonly [Key, string, string])[];
  config: Partial<Record<Key, string | null>>;
  update: (key: Key, value: string | null) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map(([key, label, fallback]) => (
        <div key={key} className="flex min-w-0 items-center gap-1 rounded-xl border border-[var(--md-sys-color-outline-variant)] p-2">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
            <input type="color" aria-label={`${label} color`} value={config[key] || fallback}
              onChange={event => update(key, event.target.value.toUpperCase())}
              className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent" />
            <span className="flex flex-col text-xs font-semibold">
              {label}
              <span className="font-mono font-normal">{config[key] || 'Auto'}</span>
            </span>
          </label>
          {config[key] && <button type="button" className="p-1 text-xs font-semibold text-[var(--md-sys-color-primary)]"
            aria-label={`Reset ${label} color`} onClick={() => update(key, null)}>Reset</button>}
        </div>
      ))}
    </div>
  );
}

export function WallColorFields({ config, setConfig }: {
  config: EngagementConfig;
  setConfig: Dispatch<SetStateAction<EngagementConfig>>;
}) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">Wall and spotlight colors</h4>
      <ColorFields options={wallColorOptions(getWallStyleOption(config.wall_style).preview)} config={config}
        update={(key, value) => setConfig(prev => ({ ...prev, [key]: value }))} />
      <p className="text-xs">Auto follows the style. A custom card color also gives floating entries a solid background.</p>
    </div>
  );
}

export function KioskBrandingFields({ config, setConfig }: {
  config: KioskConfig;
  setConfig: Dispatch<SetStateAction<KioskConfig>>;
}) {
  const update = (patch: Partial<KioskConfig>) => setConfig(prev => ({ ...prev, ...patch }));
  return (
    <details className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-4">
      <summary className="cursor-pointer font-brand font-bold">Kiosk branding</summary>
      <div className="mt-3 flex flex-col gap-4">
        <p className="text-xs">Use the event logo, title and prompt by default. These overrides apply only to the kiosk.</p>
        <ColorFields options={kioskColorOptions} config={config} update={(key, value) => update({ [key]: value })} />
        {kioskTextOptions.map(([key, label, maxLength]) => (
          <TextField key={key} label={label} variant="outlined" maxLength={maxLength} value={config[key] ?? ''}
            onChange={event => update({ [key]: event.target.value })} />
        ))}
        <LogoUploader kiosk value={config.logo_data_url ?? null} onChange={logo_data_url => update({ logo_data_url })} />
        <LogoUploader kiosk kind="background" value={config.background_data_url ?? null} onChange={background_data_url => update({ background_data_url })} />
      </div>
    </details>
  );
}
