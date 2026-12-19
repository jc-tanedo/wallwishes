import { MAX_REVIEW_LENGTH, type ReviewAnimation } from './review';

export type ReviewRevealSegment = { text: string; delay: number; duration: number };
export interface ReviewRevealPlan {
  segments: ReviewRevealSegment[];
  duration: number;
  landingDelay: number;
  attributionDelay: number;
  size: 'large' | 'medium' | 'compact';
}

function graphemes(text: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (part) => part.segment);
}

function phraseSegments(text: string): string[] {
  const tokens = text.match(/\s+|[^\s]+/gu) ?? [];
  const phrases: string[] = [];
  let phrase = '';
  for (const token of tokens) {
    phrase += token;
    if (/[.!?…](?:["'”’)]*)$/u.test(token) || phrase.length >= 32) {
      phrases.push(phrase);
      phrase = '';
    }
  }
  if (phrase) phrases.push(phrase);
  return phrases;
}

function punctuationWeight(text: string): number {
  if (/[.!?…](?:["'”’)]*)$/u.test(text)) return 2.2;
  if (/[,;:](?:["'”’)]*)$/u.test(text)) return 1.45;
  return 1;
}

export function buildReviewReveal(text: string, animation: ReviewAnimation, spotlightSeconds: number): ReviewRevealPlan {
  const content = graphemes(text).slice(0, MAX_REVIEW_LENGTH).join('');
  const glyphCount = graphemes(content).length;
  const segments = animation === 'typewriter' ? graphemes(content)
    : animation === 'kinetic' ? content.match(/\s*\S+|\s+$/gu) ?? []
    : phraseSegments(content);
  const requestedDuration = Number.isFinite(spotlightSeconds) ? Math.max(1, spotlightSeconds) : 5;
  const duration = Math.min(24, Math.max(requestedDuration, Math.max(4.5, glyphCount / 22 + 2)));
  const revealWindow = Math.max(0.5, duration - 3);
  const weights = segments.map((segment) => punctuationWeight(segment));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let elapsedWeight = 0;
  let lastDelay = 0;
  const planned = segments.map((part, index) => {
    const delay = totalWeight === 0 ? 0 : revealWindow * elapsedWeight / totalWeight;
    elapsedWeight += weights[index];
    lastDelay = delay;
    return {
      text: part,
      delay: Math.round(delay * 1000) / 1000,
      duration: animation === 'typewriter' ? 0.025 : 0.38,
    };
  });
  const landingDelay = Math.min(duration - 1.15, lastDelay + 0.5);
  const attributionDelay = Math.min(duration - 0.35, landingDelay + 0.72);
  return {
    segments: planned,
    duration,
    landingDelay,
    attributionDelay,
    size: glyphCount < 70 ? 'large' : glyphCount < 210 ? 'medium' : 'compact',
  };
}

export function nextReviewScrollTop(top: number, height: number, contentHeight: number): number | null {
  const end = contentHeight - height;
  if (height <= 0 || top >= end - 1) return null;
  return Math.min(end, top + Math.ceil(height * 0.8));
}
