import { z } from 'zod';
import { kioskBrandingSchema, type KioskBranding } from './branding';

import { DEFAULT_ENGAGEMENT_CONFIG, engagementConfigSchema } from './engagement';

export const SESSION_NUMBER_SETTINGS = {
  kiosk_reset_seconds: { min: 2, max: 60, default: 5 },
  grid_columns: { min: 2, max: 8, default: 5 },
  grid_rows: { min: 1, max: 6, default: 3 },
  page_interval_seconds: { min: 4, max: 120, default: 10 },
  spotlight_seconds: { min: 2, max: 20, default: 5 },
} as const;

export const SESSION_SEED_COLOR = '#4A3B8C';
export const DEFAULT_PLEDGE_STATEMENT = 'Every pledge leaves a lasting mark. Sign below to join the wall.';

function isSettingsObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type SessionSettingsDraft = Pick<import('./types').SessionAdmin,
  | 'title' | 'subtitle' | 'pledge_statement' | 'logo_data_url' | 'seed_color' | 'default_theme'
  | 'kiosk_reset_seconds' | 'grid_columns' | 'grid_rows' | 'page_interval_seconds'
  | 'spotlight_seconds' | 'floating_signatures' | 'show_showcase_header' | 'show_pledge_names'
  | 'require_moderation' | 'kiosk_config' | 'engagement_config' | 'fields_config'
>;

export type SessionSettingsPreparation =
  | { status: 'invalid'; message: string }
  | { status: 'unchanged' }
  | { status: 'ready'; patch: Record<string, unknown> };

export function prepareSessionSettings(
  original: object,
  draft: SessionSettingsDraft
): SessionSettingsPreparation {
  const title = draft.title.trim();
  if (!title) return { status: 'invalid', message: 'Event title is required' };

  const kiosk = kioskConfigSchema.safeParse(draft.kiosk_config);
  if (!kiosk.success) {
    return { status: 'invalid', message: kiosk.error.issues[0]?.message || 'Invalid kiosk safety configuration' };
  }
  const engagement = engagementConfigSchema.safeParse(draft.engagement_config);
  if (!engagement.success) {
    return { status: 'invalid', message: engagement.error.issues[0]?.message || 'Invalid engagement configuration' };
  }

  const patch = dirtySessionSettings(original, {
    title,
    subtitle: draft.subtitle.trim(),
    pledge_statement: draft.pledge_statement.trim(),
    logo_data_url: draft.logo_data_url,
    seed_color: draft.seed_color,
    default_theme: draft.default_theme,
    kiosk_reset_seconds: draft.kiosk_reset_seconds,
    grid_columns: draft.grid_columns,
    grid_rows: draft.grid_rows,
    page_interval_seconds: draft.page_interval_seconds,
    spotlight_seconds: draft.spotlight_seconds,
    floating_signatures: draft.floating_signatures,
    show_showcase_header: draft.show_showcase_header,
    show_pledge_names: draft.show_pledge_names,
    require_moderation: draft.require_moderation,
    kiosk_config: kiosk.data,
    engagement_config: engagement.data,
    fields_config: draft.fields_config,
  });
  return Object.keys(patch).length ? { status: 'ready', patch } : { status: 'unchanged' };
}

export function dirtySessionSettings(
  original: object, draft: Record<string, unknown>
): Record<string, unknown> {
  const previous = original as Record<string, unknown>;
  return Object.fromEntries(Object.entries(draft).flatMap(([field, value]) => {
    const old = previous[field];
    if (Object.is(old, value)) return [];
    if (isSettingsObject(old) && isSettingsObject(value)) {
      const changes = dirtySessionSettings(old, value);
      return Object.keys(changes).length ? [[field, changes]] : [];
    }
    return [[field, value]];
  }));
}

export interface KioskConfig extends KioskBranding {
  lock_enabled: boolean;
  unlock_pin: string;
  attract_enabled: boolean;
  attract_idle_seconds: number;
  attract_headline: string;
  attract_subtext: string;
}

export const DEFAULT_KIOSK_CONFIG: KioskConfig = {
  lock_enabled: false,
  unlock_pin: '',
  attract_enabled: false,
  attract_idle_seconds: 45,
  attract_headline: 'Tap to Sign the Pledge Wall',
  attract_subtext: 'Add your signature to the live event wall.',
};

export const kioskConfigSchema = kioskBrandingSchema.extend({
  lock_enabled: z.boolean().default(false),
  unlock_pin: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^\d{4,8}$/.test(v),
      'Unlock PIN must be 4 to 8 digits (or empty for long-press unlock)'
    )
    .default(''),
  attract_enabled: z.boolean().default(false),
  attract_idle_seconds: z.coerce.number().int().min(15).max(300).default(45),
  attract_headline: z
    .string()
    .trim()
    .min(1, 'Attract headline is required')
    .max(120)
    .default(DEFAULT_KIOSK_CONFIG.attract_headline),
  attract_subtext: z
    .string()
    .trim()
    .max(240)
    .default(DEFAULT_KIOSK_CONFIG.attract_subtext),
});

export function normalizeKioskConfig(
  raw: Partial<KioskConfig> | null | undefined
): KioskConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_KIOSK_CONFIG };
  }

  const parsedPin = typeof raw.unlock_pin === 'string' ? raw.unlock_pin.trim() : '';
  const unlock_pin = /^\d{4,8}$/.test(parsedPin) ? parsedPin : '';

  const rawIdle = Number(raw.attract_idle_seconds);
  const attract_idle_seconds = Number.isFinite(rawIdle)
    ? Math.max(15, Math.min(300, Math.round(rawIdle)))
    : DEFAULT_KIOSK_CONFIG.attract_idle_seconds;

  const rawHeadline = typeof raw.attract_headline === 'string' ? raw.attract_headline.trim() : '';
  const attract_headline = rawHeadline
    ? rawHeadline.slice(0, 120)
    : DEFAULT_KIOSK_CONFIG.attract_headline;

  const attract_subtext =
    typeof raw.attract_subtext === 'string'
      ? raw.attract_subtext.trim().slice(0, 240)
      : DEFAULT_KIOSK_CONFIG.attract_subtext;

  return {
    ...kioskBrandingSchema.safeParse(raw).data,
    lock_enabled: Boolean(raw.lock_enabled),
    unlock_pin,
    attract_enabled: Boolean(raw.attract_enabled),
    attract_idle_seconds,
    attract_headline,
    attract_subtext,
  };
}

export function isKioskLocked(config: Pick<KioskConfig, 'lock_enabled'>, unlockedLocally: boolean): boolean {
  return Boolean(config.lock_enabled && !unlockedLocally);
}

export function verifyKioskPin(config: KioskConfig, attempt: string): boolean {
  const configured = config.unlock_pin.trim();
  if (!configured) return true;
  return attempt.trim() === configured;
}

const defaultPreset = {
  floating_signatures: true,
  show_showcase_header: false,
  show_pledge_names: true,
  require_moderation: false,
  kiosk_config: DEFAULT_KIOSK_CONFIG,
  engagement_config: DEFAULT_ENGAGEMENT_CONFIG,
};

export const SESSION_PRESETS = {
  standard: defaultPreset,
  keynote: {
    ...defaultPreset,
    show_showcase_header: true,
    require_moderation: true,
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, lock_enabled: true, attract_enabled: true },
    engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, show_message_ticker: true },
  },
  goal: {
    ...defaultPreset,
    floating_signatures: false,
    show_showcase_header: true,
    engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, goal_enabled: true },
  },
  board: {
    ...defaultPreset,
    show_pledge_names: false,
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, attract_enabled: true },
    engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, wall_layout: 'collage' as const },
  },
};
