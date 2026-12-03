import { z } from 'zod';

export type ThemeMode = 'light' | 'dark';

export interface FieldSetting {
  enabled: boolean;
  required: boolean;
  label: string;
}

export interface FieldsConfig {
  organization: FieldSetting;
  email: FieldSetting;
  phone: FieldSetting;
  message: FieldSetting;
}

export const DEFAULT_FIELDS_CONFIG: FieldsConfig = {
  organization: {
    enabled: true,
    required: false,
    label: 'Organization / Role',
  },
  email: {
    enabled: false,
    required: false,
    label: 'Email Address',
  },
  phone: {
    enabled: false,
    required: false,
    label: 'Phone Number',
  },
  message: {
    enabled: false,
    required: false,
    label: 'Personal Pledge Note',
  },
};

export const SEED_COLOR_PRESETS = [
  { name: 'Royal Indigo', hex: '#4A3B8C' },
  { name: 'Swarnim Gold', hex: '#9C6F17' },
  { name: 'Emerald', hex: '#1B6B50' },
  { name: 'Crimson Rose', hex: '#9B2C4A' },
  { name: 'Ocean Teal', hex: '#00658E' },
  { name: 'Slate', hex: '#475569' },
] as const;

export interface SessionPublic {
  id: string;
  title: string;
  subtitle: string;
  pledge_statement: string;
  logo_data_url: string | null;
  seed_color: string;
  default_theme: ThemeMode;
  kiosk_reset_seconds: number;
  grid_columns: number;
  grid_rows: number;
  page_interval_seconds: number;
  spotlight_seconds: number;
  floating_signatures: boolean;
  show_showcase_header: boolean;
  show_pledge_names: boolean;
  showcase_background: ShowcaseBackground | null;
  fields_config: FieldsConfig;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface SessionSummary {
  id: string;
  title: string;
  created_at: string;
  archived_at: string | null;
  pledge_count: number;
}

export interface SessionCounts {
  total: number;
  visible: number;
  hidden: number;
}

export interface SignatureStrokeData {
  width: number;
  height: number;
  viewBox: string;
  paths: string[];
}

export interface PledgeRecord {
  id: string;
  session_id: string;
  name: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  signature_svg: string;
  signature_strokes: SignatureStrokeData;
  is_hidden: boolean;
  created_at: string;
}

export type SSEEventPayload =
  | { type: 'connected'; sessionId: string; timestamp: string }
  | { type: 'pledge:created'; pledge: PledgeRecord }
  | { type: 'pledge:updated'; pledge: PledgeRecord }
  | { type: 'pledge:deleted'; pledgeId: string }
  | { type: 'pledge:spotlight'; pledge: PledgeRecord }
  | { type: 'session:updated'; session: SessionPublic };

export const fieldSettingSchema = z.object({
  enabled: z.boolean(),
  required: z.boolean(),
  label: z.string().trim().min(1).max(60),
});

export const fieldsConfigSchema = z.object({
  organization: fieldSettingSchema,
  email: fieldSettingSchema,
  phone: fieldSettingSchema,
  message: fieldSettingSchema,
});

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Seed color must be a 6-digit hex color like #4A3B8C');

function imageDataUrlSchema(label: string) {
  return z.string()
    .max(2_800_000, label + ' image must be under 2 MB')
    .regex(
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/,
      label + ' must be a valid PNG, JPEG, or WebP image'
    );
}

export const logoDataUrlSchema = z
  .union([z.literal(''), z.null(), imageDataUrlSchema('Logo')])
  .optional()
  .transform((val) => (val === '' || val === undefined ? null : val));

export const DEFAULT_SHOWCASE_BACKGROUND = {
  opacity: 35,
  x: 0,
  y: 0,
  rotation: 0,
  scale: 100,
  fit: 'cover',
} as const;

export const showcaseBackgroundSchema = z.object({
  image_data_url: imageDataUrlSchema('Background'),
  opacity: z.number().min(0).max(100).default(DEFAULT_SHOWCASE_BACKGROUND.opacity),
  x: z.number().min(-100).max(100).default(DEFAULT_SHOWCASE_BACKGROUND.x),
  y: z.number().min(-100).max(100).default(DEFAULT_SHOWCASE_BACKGROUND.y),
  rotation: z.number().min(-180).max(180).default(DEFAULT_SHOWCASE_BACKGROUND.rotation),
  scale: z.number().min(25).max(300).default(DEFAULT_SHOWCASE_BACKGROUND.scale),
  fit: z.enum(['cover', 'contain']).default(DEFAULT_SHOWCASE_BACKGROUND.fit),
});

export type ShowcaseBackground = z.infer<typeof showcaseBackgroundSchema>;

export const createSessionSchema = z.object({
  title: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : 'Community Pledge Wall')),
  subtitle: z.string().trim().max(160).optional().default(''),
  pledge_statement: z
    .string()
    .trim()
    .max(320)
    .optional()
    .transform((val) =>
      val && val.length > 0
        ? val
        : 'Every pledge leaves a lasting mark. Sign below to join the wall.'
    ),
  logo_data_url: logoDataUrlSchema,
  seed_color: hexColorSchema.optional().default('#4A3B8C'),
  default_theme: z.enum(['light', 'dark']).optional().default('light'),
  kiosk_reset_seconds: z.coerce.number().int().min(2).max(60).optional().default(5),
  grid_columns: z.coerce.number().int().min(2).max(8).optional().default(5),
  grid_rows: z.coerce.number().int().min(1).max(6).optional().default(3),
  page_interval_seconds: z.coerce.number().int().min(4).max(120).optional().default(10),
  spotlight_seconds: z.coerce.number().int().min(2).max(20).optional().default(5),
  floating_signatures: z.boolean().default(true),
  show_showcase_header: z.boolean().default(false),
  show_pledge_names: z.boolean().default(true),
  showcase_background: showcaseBackgroundSchema.nullable().optional(),
  fields_config: fieldsConfigSchema.optional().default(DEFAULT_FIELDS_CONFIG),
});

export const updateSessionSchema = z.object({
  title: z.string().trim().min(1, 'Event title is required').max(120).optional(),
  subtitle: z.string().trim().max(160).optional(),
  pledge_statement: z.string().trim().max(320).optional(),
  logo_data_url: logoDataUrlSchema.optional(),
  seed_color: hexColorSchema.optional(),
  default_theme: z.enum(['light', 'dark']).optional(),
  kiosk_reset_seconds: z.coerce.number().int().min(2).max(60).optional(),
  grid_columns: z.coerce.number().int().min(2).max(8).optional(),
  grid_rows: z.coerce.number().int().min(1).max(6).optional(),
  page_interval_seconds: z.coerce.number().int().min(4).max(120).optional(),
  spotlight_seconds: z.coerce.number().int().min(2).max(20).optional(),
  floating_signatures: z.boolean().optional(),
  show_showcase_header: z.boolean().optional(),
  show_pledge_names: z.boolean().optional(),
  showcase_background: showcaseBackgroundSchema.nullable().optional(),
  fields_config: fieldsConfigSchema.optional(),
});

export const createPledgeSchema = z.object({
  name: z.string().trim().max(100).optional(),
  organization: z.string().trim().max(120).optional().nullable(),
  email: z.string().trim().max(160).optional().nullable(),
  phone: z.string().trim().max(60).optional().nullable(),
  message: z.string().trim().max(400).optional().nullable(),
  paths: z
    .array(z.string().min(1).max(100_000, 'One or more strokes in your signature are too long. Please clear it and try again.'))
    .min(1, 'Please draw your signature before submitting')
    .max(250, 'Signature has too many strokes'),
});

export const updatePledgeSchema = z.object({
  is_hidden: z.boolean().optional(),
  name: z.string().trim().max(100).optional(),
  organization: z.string().trim().max(120).nullable().optional(),
});

export const archiveSessionSchema = z.object({ archived: z.boolean() });

export const sessionBackupSchema = z.object({
  format: z.literal('wallwishes-session'),
  version: z.literal(1),
  session: updateSessionSchema.extend({ title: z.string().trim().min(1).max(120) }),
  pledges: z.array(createPledgeSchema.extend({
    created_at: z.string().datetime({ offset: true }),
    is_hidden: z.boolean(),
  })),
});

export type SessionBackup = z.infer<typeof sessionBackupSchema>;
