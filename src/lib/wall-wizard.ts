import { canFloat, kioskBrandingSchema, wallColorsSchema } from './branding';
import {
  engagementConfigSchema,
  getWallStyleOption,
  type EngagementConfig,
} from './engagement';
import {
  DEFAULT_PLEDGE_STATEMENT,
  DEFAULT_KIOSK_CONFIG,
  SESSION_PRESETS,
  kioskConfigSchema,
  type KioskConfig,
} from './session-config';
import { FIELDS_CONFIG_KEYS, type FieldsConfig, type ThemeMode } from './types';
import {
  DEFAULT_REVIEW_ANIMATION,
  DEFAULT_REVIEW_PROMPT,
  DEFAULT_REVIEW_TITLE,
  REVIEW_ANIMATION_OPTIONS,
  resolveSubmissionDefaults,
  type ReviewAnimation,
  type SubmissionType,
} from './review';

export const WALL_WIZARD_STEPS = ['mode', 'basics', 'style', 'guests', 'review'] as const;
export type WallWizardStepId = (typeof WALL_WIZARD_STEPS)[number];
export type WizardPreviewMode = 'wall' | 'kiosk' | 'attract';

export function resolveEffectivePreviewMode(
  mode: WizardPreviewMode,
  attractEnabled: boolean
): WizardPreviewMode {
  return mode === 'attract' && !attractEnabled ? 'kiosk' : mode;
}

export interface WallWizardStepMeta {
  index: number;
  id: WallWizardStepId;
  shortLabel: string;
  title: string;
  description: string;
  defaultPreview: WizardPreviewMode;
}

export const WALL_WIZARD_STEP_META: ReadonlyArray<WallWizardStepMeta> = [
  {
    index: 0,
    id: 'mode',
    shortLabel: 'Mode',
    title: 'Choose a Wall Mode',
    description: 'Choose how guests contribute. The mode is fixed after launch.',
    defaultPreview: 'wall',
  },
  {
    index: 1,
    id: 'basics',
    shortLabel: 'Event',
    title: 'Name & Welcome Prompt',
    description: 'Pick a starting template and give your wall an optional title, prompt, or logo.',
    defaultPreview: 'wall',
  },
  {
    index: 2,
    id: 'style',
    shortLabel: 'Look & Style',
    title: 'Board Look & Colors',
    description: 'Choose the visual style, colors, and layout your guests see on the big screen.',
    defaultPreview: 'wall',
  },
  {
    index: 3,
    id: 'guests',
    shortLabel: 'Guests & Safety',
    title: 'Guest Form & Event Safety',
    description: 'Pick what guests fill out at the kiosk, plus optional goals, keepsakes, or moderation.',
    defaultPreview: 'kiosk',
  },
  {
    index: 4,
    id: 'review',
    shortLabel: 'Review',
    title: 'Review & Launch',
    description: 'Double-check your setup before generating your Kiosk, Showcase, and Admin QR codes.',
    defaultPreview: 'wall',
  },
];

export const WALL_WIZARD_PRESET_CARDS: ReadonlyArray<{
  id: keyof typeof SESSION_PRESETS;
  label: string;
  description: string;
}> = [
  {
    id: 'standard',
    label: 'Open Event',
    description: 'Open signing wall with instant live reveal on the big screen.',
  },
  {
    id: 'keynote',
    label: 'Stage / Keynote',
    description: 'Approve pledges first, lock the kiosk stand, and show a live note ticker.',
  },
  {
    id: 'goal',
    label: 'Pledge Goal Drive',
    description: 'Track pledges toward a live goal bar with milestone celebrations.',
  },
  {
    id: 'board',
    label: 'Signing Board',
    description: 'Organic collage layout with signatures only and an idle invite screen.',
  },
];

export function getWizardStepIndex(step: WallWizardStepId): number {
  const idx = WALL_WIZARD_STEPS.indexOf(step);
  return idx === -1 ? 0 : idx;
}

export function getNextWizardStep(step: WallWizardStepId): WallWizardStepId | null {
  const idx = getWizardStepIndex(step);
  return idx < WALL_WIZARD_STEPS.length - 1 ? WALL_WIZARD_STEPS[idx + 1] : null;
}

export function getPreviousWizardStep(step: WallWizardStepId): WallWizardStepId | null {
  const idx = getWizardStepIndex(step);
  return idx > 0 ? WALL_WIZARD_STEPS[idx - 1] : null;
}

export interface WallWizardDraft {
  submission_type: SubmissionType;
  review_animation: ReviewAnimation;
  title: string;
  subtitle: string;
  pledge_statement: string;
  logo_data_url: string | null;
  seed_color: string;
  default_theme: ThemeMode;
  floating_signatures: boolean;
  show_showcase_header: boolean;
  show_pledge_names: boolean;
  require_moderation: boolean;
  kiosk_config: KioskConfig;
  engagement_config: EngagementConfig;
  fields_config: FieldsConfig;
}

export type WizardValidationResult =
  | { ok: true }
  | { ok: false; error: string; targetStep: WallWizardStepId };

export function applyWizardPreset(draft: WallWizardDraft, name: keyof typeof SESSION_PRESETS) {
  const preset = SESSION_PRESETS[name];
  const { attract_headline, attract_subtext } = draft.kiosk_config;
  const { goal_label, keepsake_headline } = draft.engagement_config;
  return {
    ...preset,
    kiosk_config: { ...preset.kiosk_config, ...kioskBrandingSchema.parse(draft.kiosk_config), attract_headline, attract_subtext },
    engagement_config: { ...preset.engagement_config, ...wallColorsSchema.parse(draft.engagement_config), goal_label, keepsake_headline },
  };
}

export function switchWizardSubmissionType(
  draft: WallWizardDraft,
  submissionType: SubmissionType
): WallWizardDraft {
  if (draft.submission_type === submissionType) return draft;

  const previous = resolveSubmissionDefaults(draft.submission_type);
  const next = resolveSubmissionDefaults(submissionType);
  const kioskConfig = {
    ...draft.kiosk_config,
    attract_headline:
      draft.kiosk_config.attract_headline === previous.attractHeadline ||
      draft.kiosk_config.attract_headline === DEFAULT_KIOSK_CONFIG.attract_headline
        ? next.attractHeadline
        : draft.kiosk_config.attract_headline,
    attract_subtext:
      draft.kiosk_config.attract_subtext === previous.attractSubtext ||
      draft.kiosk_config.attract_subtext === DEFAULT_KIOSK_CONFIG.attract_subtext
        ? next.attractSubtext
        : draft.kiosk_config.attract_subtext,
  };

  return {
    ...draft,
    submission_type: submissionType,
    title:
      !draft.title.trim() || draft.title === previous.title ? next.title : draft.title,
    pledge_statement:
      !draft.pledge_statement.trim() ||
      draft.pledge_statement === previous.prompt ||
      draft.pledge_statement === DEFAULT_PLEDGE_STATEMENT ||
      draft.pledge_statement === DEFAULT_REVIEW_PROMPT
        ? next.prompt
        : draft.pledge_statement,
    kiosk_config: kioskConfig,
    engagement_config: {
      ...draft.engagement_config,
      goal_label:
        draft.engagement_config.goal_label === previous.goalLabel
          ? next.goalLabel
          : draft.engagement_config.goal_label,
      keepsake_headline:
        draft.engagement_config.keepsake_headline === previous.keepsakeHeadline
          ? next.keepsakeHeadline
          : draft.engagement_config.keepsake_headline,
    },
  };
}

export function validateWizardStep(
  step: WallWizardStepId,
  draft: WallWizardDraft
): WizardValidationResult {
  if (step === 'mode' || step === 'basics' || step === 'style') {
    return { ok: true };
  }

  const parsedKiosk = kioskConfigSchema.safeParse(draft.kiosk_config);
  if (!parsedKiosk.success) {
    return {
      ok: false,
      error: parsedKiosk.error.issues[0]?.message || 'Check kiosk safety settings',
      targetStep: 'guests',
    };
  }

  const parsedEngagement = engagementConfigSchema.safeParse(draft.engagement_config);
  if (!parsedEngagement.success) {
    return {
      ok: false,
      error: parsedEngagement.error.issues[0]?.message || 'Check engagement settings',
      targetStep: 'guests',
    };
  }

  const blankField = FIELDS_CONFIG_KEYS.find(
    (key) => draft.fields_config[key].enabled && !draft.fields_config[key].label.trim()
  );
  if (blankField) {
    return {
      ok: false,
      error: 'Enabled guest intake field labels cannot be blank',
      targetStep: 'guests',
    };
  }

  return { ok: true };
}

export interface WizardReviewSection {
  step: WallWizardStepId;
  heading: string;
  items: string[];
}

export function buildWizardReviewSummary(draft: WallWizardDraft): WizardReviewSection[] {
  const titleText = draft.title.trim() || (draft.submission_type === 'textarea' ? DEFAULT_REVIEW_TITLE : 'Community Pledge Wall');
  const promptText = draft.submission_type === 'textarea' && (!draft.pledge_statement.trim() || draft.pledge_statement === DEFAULT_PLEDGE_STATEMENT)
    ? DEFAULT_REVIEW_PROMPT
    : draft.pledge_statement.trim() || DEFAULT_PLEDGE_STATEMENT;
  const animationLabel = REVIEW_ANIMATION_OPTIONS.find(
    ({ value }) => value === draft.review_animation
  )?.label ?? DEFAULT_REVIEW_ANIMATION;
  const modeItems = [
    `Submission: ${draft.submission_type === 'textarea' ? 'Written review' : 'Illustration'} · fixed after launch`,
    ...(draft.submission_type === 'textarea'
      ? [`Review reveal: ${animationLabel}`, 'Optional star rating']
      : []),
  ];
  const basicsItems = [
    `Title: ${titleText}${draft.subtitle.trim() ? ` (${draft.subtitle.trim()})` : ''}`,
    `Logo: ${draft.logo_data_url ? 'Custom logo uploaded' : 'No custom logo'}`,
    `Prompt: "${promptText}"`,
  ];

  const styleOption = getWallStyleOption(draft.engagement_config.wall_style);
  const isClassic = styleOption.value === 'classic';
  const review = draft.submission_type === 'textarea';
  const names = review
    ? (draft.show_pledge_names ? 'Reviewer names shown' : 'Reviewer names hidden')
    : (draft.show_pledge_names ? 'Signer names shown' : 'Signatures only');
  const floating = review ? 'Reviews directly on wall' : 'Floating ink directly on wall';
  const styleItems = [
    `Style: ${styleOption.label} (${styleOption.animationLabel})`,
    `Layout & Mode: ${draft.engagement_config.wall_layout === 'collage' ? 'Organic Collage' : 'Dynamic Grid'} · ${draft.default_theme === 'dark' ? 'Dark' : 'Light'} mode`,
    isClassic
      ? `Cards: ${draft.floating_signatures && canFloat(draft.engagement_config) ? floating : 'Paper cards on wall'}`
      : `Cards: ${styleOption.label} themed frames`,
    `Display: ${draft.show_showcase_header ? 'Header banner on' : 'Full-bleed wall (no header)'} · ${names}`,
  ];

  const enabledFields = FIELDS_CONFIG_KEYS
    .filter((key) => draft.fields_config[key].enabled)
    .map((key) => draft.fields_config[key].label.trim() || key);

  const lockLabel = draft.kiosk_config.lock_enabled
    ? draft.kiosk_config.unlock_pin.trim()
      ? 'PIN lock enabled'
      : 'Long-press hold lock enabled'
    : 'Open kiosk (no staff lock)';

  const kioskItems = [
    `Guest Form: ${draft.submission_type === 'textarea' ? 'Written review' : 'Signature'}${enabledFields.length ? `, ${enabledFields.join(', ')}` : ' only'}`,
    `Kiosk Access: ${lockLabel}`,
    `Idle Screen: ${draft.kiosk_config.attract_enabled ? `Invite screen after ${draft.kiosk_config.attract_idle_seconds}s` : 'Off'}`,
  ];

  const engagementItems = [
    `Moderation: ${draft.require_moderation ? 'Pre-moderation queue (approve before wall display)' : 'Instant live reveal'}`,
    `Goal Bar: ${draft.engagement_config.goal_enabled ? `${draft.engagement_config.goal_label} (${draft.engagement_config.goal_target.toLocaleString()} ${review ? 'reviews' : 'pledges'})` : 'Off'}`,
    `Share & Notes: ${draft.engagement_config.keepsake_enabled ? 'Digital keepsake card on' : 'Keepsake off'} · ${draft.engagement_config.show_message_ticker ? 'Message ticker on' : 'Ticker off'}`,
  ];

  return [
    { step: 'mode', heading: 'Wall Mode', items: modeItems },
    { step: 'basics', heading: 'Event Basics', items: basicsItems },
    { step: 'style', heading: 'Look & Style', items: styleItems },
    { step: 'guests', heading: 'Guest Kiosk', items: kioskItems },
    { step: 'guests', heading: 'Engagement & Moderation', items: engagementItems },
  ];
}
