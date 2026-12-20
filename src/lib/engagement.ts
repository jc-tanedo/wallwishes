import { z } from 'zod';
import { wallColorsSchema, type WallColors } from './branding';

export type WallLayoutMode = 'grid' | 'collage';

export const WALL_STYLES = [
  'classic',
  'corkboard',
  'pegboard',
  'guestbook',
  'plaques',
  'gala',
  'blueprint',
] as const;

export type WallStyle = (typeof WALL_STYLES)[number];

export interface WallStylePreviewPalette {
  board: string;
  boardBorder: string;
  card: string;
  cardBorder: string;
  ink: string;
  accent: string;
}

export interface WallStyleOption {
  value: WallStyle;
  label: string;
  description: string;
  animationLabel: string;
  preview: WallStylePreviewPalette;
}

export const WALL_STYLE_OPTIONS: ReadonlyArray<WallStyleOption> = [
  {
    value: 'classic',
    label: 'Classic',
    description: 'Clean Material cards or floating ink.',
    animationLabel: 'Smooth spring',
    preview: {
      board: '#F5F2FA',
      boardBorder: '#D5CFE0',
      card: '#FFFFFF',
      cardBorder: '#E2DCEB',
      ink: '#111827',
      accent: '#6750A4',
    },
  },
  {
    value: 'corkboard',
    label: 'Corkboard',
    description: 'Pinned sticky notes on framed cork.',
    animationLabel: 'Pin pop',
    preview: {
      board: '#C98350',
      boardBorder: '#8D5224',
      card: '#FFDF79',
      cardBorder: '#D8B758',
      ink: '#111827',
      accent: '#D13550',
    },
  },
  {
    value: 'pegboard',
    label: 'Pegboard',
    description: 'Kraft tags hanging from brass hooks.',
    animationLabel: 'Hook swing',
    preview: {
      board: '#DFC094',
      boardBorder: '#9B6532',
      card: '#F1D8AD',
      cardBorder: '#C39A65',
      ink: '#24190F',
      accent: '#CCA042',
    },
  },
  {
    value: 'guestbook',
    label: 'Guestbook',
    description: 'Cream stationery with wax seals.',
    animationLabel: 'Page turn',
    preview: {
      board: '#EFE4CF',
      boardBorder: '#B79658',
      card: '#FDFAF2',
      cardBorder: '#C3A46A',
      ink: '#1B2845',
      accent: '#942634',
    },
  },
  {
    value: 'plaques',
    label: 'Plaques',
    description: 'Wooden wishing plaques on silk cords.',
    animationLabel: 'Breeze sway',
    preview: {
      board: '#EBDCCA',
      boardBorder: '#754626',
      card: '#F4DCB7',
      cardBorder: '#B7783E',
      ink: '#1F1712',
      accent: '#CC372D',
    },
  },
  {
    value: 'gala',
    label: 'Gala',
    description: 'Midnight velvet with gold foil ink.',
    animationLabel: 'Gold sheen',
    preview: {
      board: '#0D1326',
      boardBorder: '#DFB14B',
      card: '#111830',
      cardBorder: '#E8C663',
      ink: '#F5D77F',
      accent: '#F6DA84',
    },
  },
  {
    value: 'blueprint',
    label: 'Blueprint',
    description: 'Cyanotype drafting grid & white ink.',
    animationLabel: 'Plotter scan',
    preview: {
      board: '#0B3768',
      boardBorder: '#CBE6FF',
      card: '#09305C',
      cardBorder: '#BFE2FF',
      ink: '#F2F8FF',
      accent: '#A8D4FF',
    },
  },
];

export function getWallStyleOption(style: WallStyle | undefined | null): WallStyleOption {
  return WALL_STYLE_OPTIONS.find((opt) => opt.value === style) ?? WALL_STYLE_OPTIONS[0];
}

export function isWallStyle(value: unknown): value is WallStyle {
  return typeof value === 'string' && (WALL_STYLES as readonly string[]).includes(value);
}

export interface EngagementConfig extends WallColors {
  keepsake_enabled: boolean;
  keepsake_headline: string;
  keepsake_hashtag: string;
  goal_enabled: boolean;
  goal_target: number;
  goal_label: string;
  milestones_enabled: boolean;
  wall_layout: WallLayoutMode;
  wall_style: WallStyle;
  show_message_ticker: boolean;
}

export const DEFAULT_ENGAGEMENT_CONFIG: EngagementConfig = {
  keepsake_enabled: true,
  keepsake_headline: 'I signed the pledge wall!',
  keepsake_hashtag: '',
  goal_enabled: false,
  goal_target: 100,
  goal_label: 'Pledge Goal',
  milestones_enabled: true,
  wall_layout: 'grid',
  wall_style: 'classic',
  show_message_ticker: false,
};

export const engagementConfigSchema = wallColorsSchema.extend({
  keepsake_enabled: z.boolean().default(DEFAULT_ENGAGEMENT_CONFIG.keepsake_enabled),
  keepsake_headline: z
    .string()
    .trim()
    .min(1, 'Keepsake headline is required')
    .max(80)
    .default(DEFAULT_ENGAGEMENT_CONFIG.keepsake_headline),
  keepsake_hashtag: z
    .string()
    .trim()
    .max(48)
    .default(DEFAULT_ENGAGEMENT_CONFIG.keepsake_hashtag),
  goal_enabled: z.boolean().default(DEFAULT_ENGAGEMENT_CONFIG.goal_enabled),
  goal_target: z.coerce
    .number()
    .int()
    .min(5, 'Goal target must be at least 5')
    .max(100_000, 'Goal target cannot exceed 100,000')
    .default(DEFAULT_ENGAGEMENT_CONFIG.goal_target),
  goal_label: z
    .string()
    .trim()
    .min(1, 'Goal label is required')
    .max(60)
    .default(DEFAULT_ENGAGEMENT_CONFIG.goal_label),
  milestones_enabled: z.boolean().default(DEFAULT_ENGAGEMENT_CONFIG.milestones_enabled),
  wall_layout: z.enum(['grid', 'collage']).default(DEFAULT_ENGAGEMENT_CONFIG.wall_layout),
  wall_style: z.enum(WALL_STYLES).default(DEFAULT_ENGAGEMENT_CONFIG.wall_style),
  show_message_ticker: z.boolean().default(DEFAULT_ENGAGEMENT_CONFIG.show_message_ticker),
});

export function normalizeEngagementConfig(
  raw: Partial<EngagementConfig> | null | undefined
): EngagementConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ENGAGEMENT_CONFIG };
  }

  const rawHeadline =
    typeof raw.keepsake_headline === 'string' ? raw.keepsake_headline.trim() : '';
  const keepsake_headline = rawHeadline
    ? rawHeadline.slice(0, 80)
    : DEFAULT_ENGAGEMENT_CONFIG.keepsake_headline;

  const keepsake_hashtag =
    typeof raw.keepsake_hashtag === 'string'
      ? raw.keepsake_hashtag.trim().slice(0, 48)
      : DEFAULT_ENGAGEMENT_CONFIG.keepsake_hashtag;

  const rawTarget = Number(raw.goal_target);
  const goal_target = Number.isFinite(rawTarget)
    ? Math.max(5, Math.min(100_000, Math.round(rawTarget)))
    : DEFAULT_ENGAGEMENT_CONFIG.goal_target;

  const rawLabel = typeof raw.goal_label === 'string' ? raw.goal_label.trim() : '';
  const goal_label = rawLabel
    ? rawLabel.slice(0, 60)
    : DEFAULT_ENGAGEMENT_CONFIG.goal_label;

  return {
    ...wallColorsSchema.safeParse(raw).data,
    keepsake_enabled:
      raw.keepsake_enabled === undefined
        ? DEFAULT_ENGAGEMENT_CONFIG.keepsake_enabled
        : Boolean(raw.keepsake_enabled),
    keepsake_headline,
    keepsake_hashtag,
    goal_enabled: Boolean(raw.goal_enabled),
    goal_target,
    goal_label,
    milestones_enabled:
      raw.milestones_enabled === undefined
        ? DEFAULT_ENGAGEMENT_CONFIG.milestones_enabled
        : Boolean(raw.milestones_enabled),
    wall_layout: raw.wall_layout === 'collage' ? 'collage' : 'grid',
    wall_style: isWallStyle(raw.wall_style) ? raw.wall_style : DEFAULT_ENGAGEMENT_CONFIG.wall_style,
    show_message_ticker: Boolean(raw.show_message_ticker),
  };
}

export function formatHashtag(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/^#+/, '');
  return cleaned ? `#${cleaned}` : '';
}

export interface GoalProgress {
  enabled: boolean;
  current: number;
  target: number;
  ratio: number;
  percent: number;
  reached: boolean;
}

export function computeGoalProgress(
  currentCount: number,
  config: EngagementConfig
): GoalProgress {
  const target = Math.max(1, config.goal_target);
  const current = Math.max(0, currentCount);
  const ratio = Math.min(1, current / target);
  const percent = Math.round(ratio * 100);
  return {
    enabled: config.goal_enabled,
    current,
    target,
    ratio,
    percent,
    reached: current >= target,
  };
}

export function computeMilestoneThresholds(target: number): number[] {
  if (!Number.isFinite(target) || target < 1) return [];
  const safeTarget = Math.round(target);
  const candidates = [
    Math.round(safeTarget * 0.25),
    Math.round(safeTarget * 0.5),
    Math.round(safeTarget * 0.75),
    safeTarget,
  ].filter((n) => n >= 1 && n <= safeTarget);
  return [...new Set(candidates)].sort((a, b) => a - b);
}

export interface MilestoneEvent {
  count: number;
  target: number;
  percent: number;
  isGoalReached: boolean;
}

export function detectCrossedMilestone(
  previousCount: number,
  nextCount: number,
  config: EngagementConfig
): MilestoneEvent | null {
  if (!config.goal_enabled || !config.milestones_enabled || nextCount <= previousCount) {
    return null;
  }

  const target = Math.max(1, config.goal_target);
  const thresholds = computeMilestoneThresholds(target);
  let crossed: number | null = null;
  for (const t of thresholds) {
    if (previousCount < t && nextCount >= t) {
      crossed = t;
    }
  }
  if (crossed === null) return null;

  return {
    count: crossed,
    target,
    percent: Math.round((crossed / target) * 100),
    isGoalReached: crossed >= target,
  };
}

export interface CollagePlacement {
  pledgeId: string;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
  rotationDeg: number;
  scale: number;
  zIndex: number;
}

export function hashUnit(seedStr: string, salt: number): number {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10_000) / 10_000;
}

export const COLLAGE_HIGHLIGHT_SCALE = 1.04;

export function computeCollagePlacements(
  pledgeIds: string[],
  cols: number,
  rows: number,
  boardAspect = 16 / 9
): CollagePlacement[] {
  const safeCols = Math.max(2, cols);
  const safeRows = Math.max(1, rows);
  const cellW = 94 / safeCols;
  const cellH = 92 / safeRows;
  const widthPercent = cellW * 0.85;
  const heightPercent = Math.min(46, cellH * 0.84);
  // A wide, shallow card needs less tilt than a square one to clear the next row.
  const aspect = boardAspect > 0 && Number.isFinite(boardAspect) ? boardAspect : 16 / 9;
  const ratio = aspect * cellW / cellH;
  const tilt = Math.min(1, ratio, 1 / ratio) * 5;

  return pledgeIds.map((pledgeId, idx) => {
    const col = idx % safeCols;
    const row = Math.floor(idx / safeCols) % safeRows;
    const rx = hashUnit(`${pledgeId}:x`, idx);
    const ry = hashUnit(`${pledgeId}:y`, idx);
    const rr = hashUnit(`${pledgeId}:r`, idx);
    const rs = hashUnit(`${pledgeId}:s`, idx);

    const rotationDeg = (rr * 2 - 1) * tilt;
    const radians = Math.abs(rotationDeg) * Math.PI / 180;
    const scale = 0.94 + rs * 0.07;
    // Reserve the entire rotated bounding box, even at peak highlight size.
    // Jitter only within the remaining space so reordering never hides a neighbor.
    const peak = scale * COLLAGE_HIGHLIGHT_SCALE;
    const w = peak * (widthPercent * Math.cos(radians) + heightPercent * Math.sin(radians) / aspect);
    const h = peak * (heightPercent * Math.cos(radians) + widthPercent * Math.sin(radians) * aspect);
    return {
      pledgeId,
      leftPercent: 3 + (col + 0.5) * cellW + (rx - 0.5) * Math.max(0, cellW * 0.96 - w),
      topPercent: 4 + (row + 0.5) * cellH + (ry - 0.5) * Math.max(0, cellH * 0.96 - h),
      widthPercent,
      heightPercent,
      rotationDeg,
      scale,
      zIndex: 1 + (idx % 5),
    };
  });
}
