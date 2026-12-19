import { z } from 'zod';
import { DEFAULT_REVIEW_ANIMATION, DEFAULT_SUBMISSION_TYPE, MAX_REVIEW_LENGTH, REVIEW_ANIMATIONS, SUBMISSION_TYPES, resolveSubmissionDefaults, sanitizeReviewText, type ReviewAnimation, type SubmissionType } from './review';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  WALL_STYLES,
  WALL_STYLE_OPTIONS,
  engagementConfigSchema,
  getWallStyleOption,
  isWallStyle,
  type EngagementConfig,
  type WallLayoutMode,
  type WallStyle,
  type WallStyleOption,
  type WallStylePreviewPalette,
} from './engagement';
import {
  DEFAULT_KIOSK_CONFIG,
  SESSION_NUMBER_SETTINGS,
  SESSION_SEED_COLOR,
  kioskConfigSchema,
  type KioskConfig,
  type SessionSettingsDraft,
} from './session-config';

export {
  DEFAULT_ENGAGEMENT_CONFIG,
  WALL_STYLES,
  WALL_STYLE_OPTIONS,
  engagementConfigSchema,
  getWallStyleOption,
  isWallStyle,
  type EngagementConfig,
  type WallLayoutMode,
  type WallStyle,
  type WallStyleOption,
  type WallStylePreviewPalette,
  DEFAULT_KIOSK_CONFIG,
  kioskConfigSchema,
  type KioskConfig,
};

export type ThemeMode = 'light' | 'dark';
export type ModerationStatus = 'approved' | 'pending' | 'rejected';

export const moderationStatusSchema = z.enum(['approved', 'pending', 'rejected']);

export interface FieldSetting {
  enabled: boolean;
  required: boolean;
  label: string;
}

export const FIELDS_CONFIG_KEYS = ['name', 'organization', 'email', 'phone', 'message'] as const;
export type FieldConfigKey = (typeof FIELDS_CONFIG_KEYS)[number];

export interface FieldsConfig {
  name: FieldSetting;
  organization: FieldSetting;
  email: FieldSetting;
  phone: FieldSetting;
  message: FieldSetting;
}

export const DEFAULT_FIELDS_CONFIG: FieldsConfig = {
  name: {
    enabled: true,
    required: false,
    label: 'Full Name',
  },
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

export function normalizeFieldsConfig(
  raw: Partial<Record<FieldConfigKey, Partial<FieldSetting> | undefined>> | null | undefined
): FieldsConfig {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    name: { ...DEFAULT_FIELDS_CONFIG.name, ...source.name },
    organization: { ...DEFAULT_FIELDS_CONFIG.organization, ...source.organization },
    email: { ...DEFAULT_FIELDS_CONFIG.email, ...source.email },
    phone: { ...DEFAULT_FIELDS_CONFIG.phone, ...source.phone },
    message: { ...DEFAULT_FIELDS_CONFIG.message, ...source.message },
  };
}

export const SEED_COLOR_PRESETS = [
  { name: 'Royal Indigo', hex: '#4A3B8C' },
  { name: 'Swarnim Gold', hex: '#9C6F17' },
  { name: 'Emerald', hex: '#1B6B50' },
  { name: 'Crimson Rose', hex: '#9B2C4A' },
  { name: 'Ocean Teal', hex: '#00658E' },
  { name: 'Slate', hex: '#475569' },
] as const;

export interface SessionAdmin {
  id: string;
  submission_type?: SubmissionType;
  review_animation?: ReviewAnimation;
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
  require_moderation: boolean;
  kiosk_config: KioskConfig;
  engagement_config: EngagementConfig;
  showcase_background: ShowcaseBackground | null;
  fields_config: FieldsConfig;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export function sessionToSettingsDraft(s: SessionAdmin): SessionSettingsDraft {
  return {
    title: s.title,
    subtitle: s.subtitle,
    pledge_statement: s.pledge_statement,
    logo_data_url: s.logo_data_url,
    seed_color: s.seed_color,
    default_theme: s.default_theme,
    kiosk_reset_seconds: s.kiosk_reset_seconds,
    grid_columns: s.grid_columns,
    grid_rows: s.grid_rows,
    page_interval_seconds: s.page_interval_seconds,
    spotlight_seconds: s.spotlight_seconds,
    floating_signatures: s.floating_signatures,
    show_showcase_header: s.show_showcase_header,
    show_pledge_names: s.show_pledge_names,
    require_moderation: s.require_moderation,
    kiosk_config: s.kiosk_config ?? DEFAULT_KIOSK_CONFIG,
    engagement_config: s.engagement_config ?? DEFAULT_ENGAGEMENT_CONFIG,
    fields_config: normalizeFieldsConfig(s.fields_config),
  };
}

export interface SessionPublic extends Omit<SessionAdmin, 'kiosk_config'> {
  kiosk_config: Omit<KioskConfig, 'unlock_pin'> & { has_unlock_pin: boolean };
}

export function toPublicSession(session: SessionAdmin | SessionPublic): SessionPublic {
  const { kiosk_config, ...rest } = session;
  if (!('unlock_pin' in kiosk_config)) return { ...rest, kiosk_config };
  const { unlock_pin, ...publicConfig } = kiosk_config;
  return { ...rest, kiosk_config: { ...publicConfig, has_unlock_pin: Boolean(unlock_pin) } };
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
  pending: number;
  hidden: number;
}

export interface SignatureStrokeData {
  width: number;
  height: number;
  viewBox: string;
  paths: string[];
}

export interface PledgeRecord {
  seq?: string;
  review_text?: string | null;
  rating?: number | null;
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
  moderation_status: ModerationStatus;
  created_at: string;
}

export function resolveNewPledgeModeration(requireModeration: boolean): {
  is_hidden: boolean;
  moderation_status: ModerationStatus;
} {
  return requireModeration
    ? { is_hidden: true, moderation_status: 'pending' }
    : { is_hidden: false, moderation_status: 'approved' };
}

export function isVisiblePledge(pledge: Pick<PledgeRecord, 'moderation_status' | 'is_hidden'>): boolean {
  return pledge.moderation_status === 'approved' && !pledge.is_hidden;
}

export function countSessionPledges(pledges: Pick<PledgeRecord, 'moderation_status' | 'is_hidden'>[]): SessionCounts {
  const counts = { total: pledges.length, visible: 0, pending: 0, hidden: 0 };
  for (const pledge of pledges) {
    if (pledge.moderation_status === 'pending') counts.pending++;
    else if (isVisiblePledge(pledge)) counts.visible++;
    else if (pledge.is_hidden) counts.hidden++;
  }
  return counts;
}

export function shouldSpotlightOnModerationUpdate(
  previous: Pick<PledgeRecord, 'moderation_status' | 'is_hidden'>,
  updated: Pick<PledgeRecord, 'moderation_status' | 'is_hidden'>
): boolean {
  return (
    previous.moderation_status === 'pending' &&
    isVisiblePledge(updated)
  );
}

export type PledgePublic = Omit<PledgeRecord, 'email' | 'phone'>;

export function toPublicPledge(pledge: PledgeRecord | PledgePublic, showNames = true): PledgePublic {
  const record = pledge as Partial<PledgeRecord> & PledgePublic;
  const { email: _email, phone: _phone, ...publicPledge } = record;
  if (pledge.review_text && !showNames) publicPledge.name = '';
  return publicPledge;
}

export function mergePledgePublicUpdate(
  existing: PledgeRecord,
  incoming: PledgePublic
): PledgeRecord {
  const safe = toPublicPledge(incoming);
  return {
    ...existing,
    ...safe,
  };
}

export type SSEEventPayload =
  | { type: 'connected'; sessionId: string; timestamp: string }
  | { type: 'pledge:created'; pledge: PledgePublic }
  | { type: 'pledge:updated'; pledge: PledgePublic }
  | { type: 'pledge:deleted'; pledgeId: string }
  | { type: 'pledge:spotlight'; pledge: PledgePublic }
  | { type: 'session:updated'; session: SessionPublic }
  | { type: 'session:deleted' }
  | { type: 'stream:revoked'; reason: 'key-rotated' };

export const fieldSettingSchema = z.object({
  enabled: z.boolean(),
  required: z.boolean(),
  label: z.string().trim().min(1).max(60),
});

const fieldsConfigObjectSchema = z.object({
  name: fieldSettingSchema,
  organization: fieldSettingSchema,
  email: fieldSettingSchema,
  phone: fieldSettingSchema,
  message: fieldSettingSchema,
});

export const fieldsConfigSchema = fieldsConfigObjectSchema.extend({
  name: fieldSettingSchema.optional().default(DEFAULT_FIELDS_CONFIG.name),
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

function numberSetting(field: keyof typeof SESSION_NUMBER_SETTINGS) {
  const { min, max } = SESSION_NUMBER_SETTINGS[field];
  return z.coerce.number().int().min(min).max(max);
}

export const createSessionSchema = z.object({
  submission_type: z.enum(SUBMISSION_TYPES).default(DEFAULT_SUBMISSION_TYPE),
  review_animation: z.enum(REVIEW_ANIMATIONS).default(DEFAULT_REVIEW_ANIMATION),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(160).optional().default(''),
  pledge_statement: z.string().trim().max(320).optional(),
  logo_data_url: logoDataUrlSchema,
  seed_color: hexColorSchema.optional().default(SESSION_SEED_COLOR),
  default_theme: z.enum(['light', 'dark']).optional().default('light'),
  kiosk_reset_seconds: numberSetting('kiosk_reset_seconds').default(SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.default),
  grid_columns: numberSetting('grid_columns').default(SESSION_NUMBER_SETTINGS.grid_columns.default),
  grid_rows: numberSetting('grid_rows').default(SESSION_NUMBER_SETTINGS.grid_rows.default),
  page_interval_seconds: numberSetting('page_interval_seconds').default(SESSION_NUMBER_SETTINGS.page_interval_seconds.default),
  spotlight_seconds: numberSetting('spotlight_seconds').default(SESSION_NUMBER_SETTINGS.spotlight_seconds.default),
  floating_signatures: z.boolean().default(true),
  show_showcase_header: z.boolean().default(false),
  show_pledge_names: z.boolean().default(true),
  require_moderation: z.boolean().optional().default(false),
  kiosk_config: kioskConfigSchema.optional().default(DEFAULT_KIOSK_CONFIG),
  engagement_config: engagementConfigSchema.optional().default(DEFAULT_ENGAGEMENT_CONFIG),
  showcase_background: showcaseBackgroundSchema.nullable().optional(),
  fields_config: fieldsConfigSchema.optional().default(DEFAULT_FIELDS_CONFIG),
}).transform((session) => {
  const defaults = resolveSubmissionDefaults(session.submission_type);
  return {
    ...session,
    submission_type: session.submission_type ?? DEFAULT_SUBMISSION_TYPE,
    review_animation: session.review_animation ?? DEFAULT_REVIEW_ANIMATION,
    title: session.title?.trim() || defaults.title,
    pledge_statement: session.pledge_statement?.trim() || defaults.prompt,
    engagement_config: session.submission_type === 'textarea'
      ? {
          ...session.engagement_config,
          keepsake_headline: session.engagement_config.keepsake_headline === 'I signed the pledge wall!' ? defaults.keepsakeHeadline : session.engagement_config.keepsake_headline,
          goal_label: session.engagement_config.goal_label === 'Pledge Goal' ? defaults.goalLabel : session.engagement_config.goal_label,
        }
      : session.engagement_config,
    kiosk_config: session.submission_type === 'textarea'
      ? {
          ...session.kiosk_config,
          attract_headline: session.kiosk_config.attract_headline === 'Tap to Sign the Pledge Wall' ? defaults.attractHeadline : session.kiosk_config.attract_headline,
          attract_subtext: session.kiosk_config.attract_subtext === DEFAULT_KIOSK_CONFIG.attract_subtext ? defaults.attractSubtext : session.kiosk_config.attract_subtext,
        }
      : session.kiosk_config,
  };
});

export const updateSessionSchema = z.object({
  title: z.string().trim().min(1, 'Event title is required').max(120).optional(),
  subtitle: z.string().trim().max(160).optional(),
  pledge_statement: z.string().trim().max(320).optional(),
  logo_data_url: logoDataUrlSchema.optional(),
  seed_color: hexColorSchema.optional(),
  default_theme: z.enum(['light', 'dark']).optional(),
  kiosk_reset_seconds: numberSetting('kiosk_reset_seconds').optional(),
  grid_columns: numberSetting('grid_columns').optional(),
  grid_rows: numberSetting('grid_rows').optional(),
  page_interval_seconds: numberSetting('page_interval_seconds').optional(),
  spotlight_seconds: numberSetting('spotlight_seconds').optional(),
  floating_signatures: z.boolean().optional(),
  show_showcase_header: z.boolean().optional(),
  show_pledge_names: z.boolean().optional(),
  require_moderation: z.boolean().optional(),
  kiosk_config: kioskConfigSchema.partial().optional(),
  engagement_config: engagementConfigSchema.partial().optional(),
  showcase_background: showcaseBackgroundSchema.nullable().optional(),
  fields_config: fieldsConfigObjectSchema.deepPartial().optional(),
});

export const MAX_TOTAL_SIGNATURE_CHARS = 750_000;

const createPledgeFieldsSchema = z.object({
  name: z.string().trim().max(100).optional(),
  organization: z.string().trim().max(120).optional().nullable(),
  email: z.string().trim().max(160).optional().nullable(),
  phone: z.string().trim().max(60).optional().nullable(),
  message: z.string().trim().max(400).optional().nullable(),
  review_text: z.string().trim().max(MAX_REVIEW_LENGTH)
    .refine(text => text === sanitizeReviewText(text), 'Review contains unsupported characters')
    .optional().nullable(),
  rating: z.number().int().min(1).max(5).optional().nullable(),
  paths: z
    .array(z.string().min(1).max(100_000, 'One or more strokes in your signature are too long. Please clear it and try again.'))
    .max(250, 'Signature has too many strokes')
    .default([]),
});

export const createPledgeSchema = createPledgeFieldsSchema.superRefine((pledge, context) => {
  const review = Boolean(pledge.review_text?.trim());
  const paths = pledge.paths ?? [];
  const rating = pledge.rating != null;
  if (!review && paths.length === 0) context.addIssue({ code: 'custom', message: 'Draw a signature or write a review before submitting' });
  if (review && paths.length > 0) context.addIssue({ code: 'custom', message: 'Submit either an illustration or a review, not both' });
  if (rating && !review) context.addIssue({ code: 'custom', message: 'A rating requires a written review' });
  if (paths.length > 0 && paths.reduce((sum, path) => sum + path.length, 0) > MAX_TOTAL_SIGNATURE_CHARS) {
    context.addIssue({ code: 'custom', message: 'Your signature is too detailed. Please clear it and try again.' });
  }
}).transform((pledge) => ({ ...pledge, paths: pledge.paths ?? [] }));

export const updatePledgeSchema = z.object({
  is_hidden: z.boolean().optional(),
  moderation_status: moderationStatusSchema.optional(),
  name: z.string().trim().max(100).optional(),
  organization: z.string().trim().max(120).nullable().optional(),
});

export const archiveSessionSchema = z.object({ archived: z.boolean() });

export const sessionPatchSchema = updateSessionSchema.merge(archiveSessionSchema.partial()).extend({
  submission_type: z.never().optional(),
  review_animation: z.never().optional(),
});

export const MAX_BACKUP_PLEDGES = 10_000;

export const sessionBackupSchema = z.object({
  format: z.literal('wallwishes-session'),
  version: z.union([z.literal(1), z.literal(2)]),
  session: updateSessionSchema.extend({
    title: z.string().trim().min(1).max(120),
    kiosk_config: kioskConfigSchema.optional(),
    engagement_config: engagementConfigSchema.optional(),
    fields_config: fieldsConfigSchema.optional(),
    submission_type: z.enum(SUBMISSION_TYPES).optional(),
    review_animation: z.enum(REVIEW_ANIMATIONS).optional(),
  }),
  pledges: z
    .array(
      createPledgeFieldsSchema.extend({
        created_at: z.string().datetime({ offset: true }),
        is_hidden: z.boolean(),
        moderation_status: moderationStatusSchema.optional(),
      })
    )
    .max(
      MAX_BACKUP_PLEDGES,
      `Backup cannot exceed ${MAX_BACKUP_PLEDGES.toLocaleString('en-US')} pledges`
    ),
}).superRefine((backup, context) => {
  const submissionType = backup.session.submission_type ?? DEFAULT_SUBMISSION_TYPE;
  if (backup.version === 2 && submissionType !== 'textarea') {
    context.addIssue({ code: 'custom', path: ['session', 'submission_type'], message: 'A version 2 backup must identify a review wall' });
  }
  backup.pledges.forEach((pledge, index) => {
    const review = Boolean(pledge.review_text?.trim());
    const paths = pledge.paths ?? [];
    if ((submissionType === 'textarea') !== review || (review ? paths.length > 0 : paths.length === 0)) {
      context.addIssue({ code: 'custom', path: ['pledges', index], message: 'Backup submission does not match the wall type' });
    }
    if (pledge.rating != null && !review) {
      context.addIssue({ code: 'custom', path: ['pledges', index, 'rating'], message: 'A rating requires a written review' });
    }
    if (paths.length > 0 && paths.reduce((sum, path) => sum + path.length, 0) > MAX_TOTAL_SIGNATURE_CHARS) {
      context.addIssue({ code: 'custom', path: ['pledges', index, 'paths'], message: 'Your signature is too detailed. Please clear it and try again.' });
    }
  });
});

export type SessionBackup = z.infer<typeof sessionBackupSchema>;
