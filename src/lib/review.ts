import { DEFAULT_PLEDGE_STATEMENT } from './session-config';

export const SUBMISSION_TYPES = ['illustration', 'textarea'] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];
export const DEFAULT_SUBMISSION_TYPE: SubmissionType = 'illustration';

export const REVIEW_ANIMATIONS = [
  'living-typography',
  'typewriter',
  'handwritten',
  'kinetic',
  'ink-bloom',
  'sticky-note',
  'constellation',
] as const;
export type ReviewAnimation = (typeof REVIEW_ANIMATIONS)[number];
export const DEFAULT_REVIEW_ANIMATION: ReviewAnimation = 'living-typography';
export const MAX_REVIEW_LENGTH = 400;
export const DEFAULT_REVIEW_TITLE = 'Community Review Wall';
export const DEFAULT_REVIEW_PROMPT = 'How was your experience? Share a review below.';

export const REVIEW_ANIMATION_OPTIONS: ReadonlyArray<{
  value: ReviewAnimation;
  label: string;
  description: string;
}> = [
  { value: 'living-typography', label: 'Living Typography', description: 'Words rise into a cinematic quote, then land on the wall.' },
  { value: 'typewriter', label: 'Typewriter', description: 'Thoughtful letters tap into view, one at a time.' },
  { value: 'handwritten', label: 'Handwritten', description: 'A flowing ink-like wipe reveals your review.' },
  { value: 'kinetic', label: 'Kinetic Typography', description: 'Important words expand and move with expressive rhythm.' },
  { value: 'ink-bloom', label: 'Ink Bloom', description: 'Soft clouds of ink condense into crisp text.' },
  { value: 'sticky-note', label: 'Sticky Note', description: 'A fresh paper note drifts in, fills, then pins to the board.' },
  { value: 'constellation', label: 'Constellation', description: 'Glowing particles gather into words among the stars.' },
];

export function isSubmissionType(value: unknown): value is SubmissionType {
  return typeof value === 'string' && (SUBMISSION_TYPES as readonly string[]).includes(value);
}

export function isReviewAnimation(value: unknown): value is ReviewAnimation {
  return typeof value === 'string' && (REVIEW_ANIMATIONS as readonly string[]).includes(value);
}

export function resolveSubmissionDefaults(type: SubmissionType) {
  return type === 'textarea'
    ? {
        title: DEFAULT_REVIEW_TITLE,
        prompt: DEFAULT_REVIEW_PROMPT,
        keepsakeHeadline: 'I shared a review!',
        goalLabel: 'Reviews',
        attractHeadline: 'Share Your Review',
        attractSubtext: 'Add your review to the live event wall.',
      }
    : {
        title: 'Community Pledge Wall',
        prompt: DEFAULT_PLEDGE_STATEMENT,
        keepsakeHeadline: 'I signed the pledge wall!',
        goalLabel: 'Pledge Goal',
        attractHeadline: 'Tap to Sign the Pledge Wall',
        attractSubtext: 'Add your signature to the live event wall.',
      };
}

export function sanitizeReviewText(text: string): string {
  return text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD');
}

export async function supportsReviewWalls(response: Response): Promise<boolean> {
  if (!response.ok) throw new Error('Could not check server support for review walls.');
  const health = await response.json();
  return health?.capabilities?.reviewWalls === true;
}

export const REVIEW_CLIENT_HEADER = 'x-wallwishes-review-walls';

export const REVIEW_UPGRADE_MESSAGE = 'Upgrade the server to create review walls. No wall was created.';
