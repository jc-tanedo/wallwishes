'use client';

import { motion, useReducedMotion, type Target, type Transition } from 'motion/react';
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { buildReviewReveal } from '@/lib/review-reveal';
import type { ReviewAnimation } from '@/lib/review';

export interface ReviewRevealProps {
  text: string;
  animation: ReviewAnimation;
  spotlightSeconds: number;
  rating?: number | null;
  name?: string | null;
  organization?: string | null;
  message?: string | null;
  className?: string;
  replayKey?: string | number;
  onComplete?: () => void;
  cardStyle?: CSSProperties;
  preview?: boolean;
  compact?: boolean;
}

type ReviewCardProps = Pick<ReviewRevealProps, 'text' | 'rating' | 'name' | 'organization' | 'className' | 'compact' | 'cardStyle'> & { fit?: boolean };

const animationCardClasses: Record<ReviewAnimation, string> = {
  'living-typography': 'review-reveal--living rounded-[2rem] border border-current/10 bg-white/95 text-slate-950 shadow-2xl dark:bg-slate-950/90 dark:text-slate-50',
  typewriter: 'review-reveal--typewriter rounded-xl border border-current/20 bg-[#f7f2e7] font-mono text-slate-950 shadow-2xl dark:bg-[#24231f] dark:text-stone-50',
  handwritten: 'review-reveal--handwritten rounded-[2rem] border border-current/10 bg-[#fffdf7] text-[#29241d] shadow-xl dark:bg-[#191a18] dark:text-[#f4f0e8]',
  kinetic: 'review-reveal--kinetic rounded-[2rem] border border-current/10 bg-[#f4f8ff] text-[#13284a] shadow-[0_35px_90px_-30px_rgba(34,90,164,.6)] dark:bg-[#101c32] dark:text-[#e8f0ff]',
  'ink-bloom': 'review-reveal--ink rounded-[2rem] border border-current/10 bg-[#faf7f2] text-[#263c36] shadow-xl dark:bg-[#18251f] dark:text-[#e7f4e9]',
  'sticky-note': 'review-reveal--sticky rounded-sm border border-amber-950/10 bg-[#ffe78a] text-[#433117] shadow-2xl dark:bg-[#433c25] dark:text-[#fff1bd]',
  constellation: 'review-reveal--constellation rounded-[2rem] border border-sky-300/20 bg-[#07131f] text-sky-50 shadow-[0_25px_100px_-30px_rgba(14,165,233,.5)]',
};

function stars(rating: number, className = '') {
  const safeRating = Math.max(0, Math.min(5, Math.round(rating)));
  return <span role="img" aria-label={`${safeRating} out of 5 stars`} className={`shrink-0 tracking-wide text-amber-500 ${className}`}>{'★'.repeat(safeRating)}<span aria-hidden="true" className="opacity-25">{'★'.repeat(5 - safeRating)}</span></span>;
}

export function ReviewCard({ text, rating, name, organization, className, cardStyle, compact = false, fit = false }: ReviewCardProps) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const card = ref.current;
    if (!fit || !card) return;

    const initialFontSize = card.style.fontSize;
    // Measure the actual wrapping, including the rating and attribution, after resize.
    const resize = () => {
      if (!card.clientHeight || !card.clientWidth) return;
      let low = 1;
      let high = 20;
      while (low < high) {
        const size = Math.ceil((low + high) / 2);
        card.style.fontSize = `${size}px`;
        if (card.scrollHeight > card.clientHeight || card.scrollWidth > card.clientWidth) high = size - 1;
        else low = size;
      }
      card.style.fontSize = `${low}px`;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(card);
    document.fonts.addEventListener('loadingdone', resize);
    return () => {
      observer.disconnect();
      card.style.fontSize = initialFontSize;
      document.fonts.removeEventListener('loadingdone', resize);
    };
  }, [fit, text, rating, name, organization]);

  return (
    <article ref={ref} style={cardStyle} className={['review-reveal-card relative w-full min-w-0 overflow-hidden rounded-2xl border border-current/10 bg-white/85 text-slate-950 shadow-lg dark:bg-slate-950/85 dark:text-white', compact ? 'review-reveal-card--compact' : '', fit ? 'review-reveal-card--fit' : '', className].filter(Boolean).join(' ')}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span aria-hidden="true" className="font-serif text-5xl leading-none text-amber-500/90">“</span>
        {rating != null && stars(rating)}
      </div>
      <p className={`${fit && text.split('\n').length > 10 ? 'whitespace-normal' : 'whitespace-pre-wrap'} break-words [overflow-wrap:anywhere] text-pretty text-left text-[clamp(.78rem,1.3vw,1.3rem)] leading-relaxed`}>{text}</p>
      <div className="mt-4 h-px w-12 bg-current/30" aria-hidden="true" />
      {(name || organization) && <footer className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-left"><span className="font-semibold">{name}</span>{organization && <span className="text-sm opacity-70">{organization}</span>}</footer>}
    </article>
  );
}

export function ReviewReveal({ text, animation, spotlightSeconds, rating, name, organization, message, className, replayKey = 0, onComplete, cardStyle, preview = false, compact = false }: ReviewRevealProps) {
  const reduceMotion = useReducedMotion();
  const plan = buildReviewReveal(text, animation, spotlightSeconds);
  const small = preview || compact;
  const dense = text.split('\n').length > 10;
  const reveal = (segmentDelay: number, segmentDuration: number, segment: string): { initial: Target; animate: Target; transition: Transition } => {
    if (reduceMotion) return { initial: { opacity: 1 }, animate: { opacity: 1 }, transition: { duration: 0 } };
    if (animation === 'typewriter') return { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { delay: segmentDelay, duration: segmentDuration } };
    if (animation === 'handwritten') return { initial: { opacity: 0, clipPath: 'inset(0 100% 0 0)' }, animate: { opacity: 1, clipPath: 'inset(0 0% 0 0)' }, transition: { delay: segmentDelay, duration: Math.max(0.32, segmentDuration), ease: 'easeOut' } };
    if (animation === 'kinetic') {
      const emphatic = /[!?]|\b(?:love|best|amazing|wonderful|excellent|perfect)\b/iu.test(segment);
      return { initial: { opacity: 0, y: 16, scale: emphatic ? 0.75 : 0.9 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { delay: segmentDelay, duration: segmentDuration, type: 'spring', stiffness: 190, damping: 20 } };
    }
    if (animation === 'ink-bloom') return { initial: { opacity: 0, filter: 'blur(10px)', scale: 1.035 }, animate: { opacity: 1, filter: 'blur(0px)', scale: 1 }, transition: { delay: segmentDelay, duration: 0.7, ease: 'easeOut' } };
    if (animation === 'sticky-note') return { initial: { opacity: 0, y: 8, rotate: -1.2 }, animate: { opacity: 1, y: 0, rotate: 0 }, transition: { delay: segmentDelay, duration: segmentDuration, ease: [0.2, 0, 0, 1] } };
    return { initial: { opacity: 0, y: 13 }, animate: { opacity: 1, y: 0 }, transition: { delay: segmentDelay, duration: segmentDuration, ease: [0.2, 0, 0, 1] } };
  };
  const lastSegment = plan.segments.at(-1);
  const lastTextTime = lastSegment ? lastSegment.delay + lastSegment.duration : 0;
  const starsDelay = lastTextTime + 0.08;

  return (
    <div className={['review-reveal relative w-full min-w-0', small ? 'review-reveal--compact' : '', className].filter(Boolean).join(' ')}>
      <motion.article
        key={replayKey}
        initial={reduceMotion ? { opacity: 1 } : animation === 'sticky-note' ? { opacity: 0, rotate: -5, y: -24, scale: 0.96 } : { opacity: 0, y: 10, scale: 0.99 }}
        animate={reduceMotion ? { opacity: 1 } : animation === 'sticky-note' ? { opacity: 1, rotate: [1, -0.4, 0], y: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : animation === 'sticky-note' ? 0.7 : 0.35, ease: [0.2, 0, 0, 1] }}
        style={cardStyle}
        className={['review-reveal__card relative z-10 mx-auto flex w-full min-w-0 max-w-4xl flex-col items-stretch gap-2', small ? 'review-reveal__card--compact' : '', animationCardClasses[animation]].join(' ')}
      >
        {animation === 'constellation' && !reduceMotion && <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <motion.i key={index} className="absolute h-1 w-1 rounded-full bg-cyan-200 shadow-[0_0_12px_2px_rgba(103,232,249,.8)]" style={{ left: `${(index * 47 + 13) % 100}%`, top: `${(index * 31 + 17) % 100}%` }} initial={{ opacity: 0, x: (index % 2 ? 1 : -1) * 52, y: (index % 3 ? 1 : -1) * 30 }} animate={{ opacity: [0, 0.85, 0.12], x: 0, y: 0 }} transition={{ delay: index * 0.025, duration: 1.1, ease: 'easeOut' }} />)}</div>}
        <div className="relative z-10 flex min-w-0 items-start justify-between gap-3">
          <motion.span aria-hidden="true" className="review-reveal__quote shrink-0 text-amber-500" initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.6 }}>
            <svg aria-hidden="true" className="h-10 w-12 sm:h-14 sm:w-16" viewBox="0 0 80 64" fill="none"><motion.path d="M33 9C18 16 10 28 10 43c0 9 5 14 13 14 8 0 14-6 14-14 0-7-5-12-12-12 2-9 7-15 14-19M70 9C55 16 47 28 47 43c0 9 5 14 13 14 8 0 14-6 14-14 0-7-5-12-12-12 2-9 7-15 14-19" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" pathLength="1" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduceMotion ? 0 : 0.85, ease: 'easeInOut' }} /></svg>
          </motion.span>
          {rating != null && <div className="flex gap-1" role="img" aria-label={`${Math.max(0, Math.min(5, Math.round(rating)))} out of 5 stars`}>{Array.from({ length: 5 }, (_, index) => <motion.span key={`${replayKey}-${index}`} aria-hidden="true" className={index < rating ? 'text-amber-500' : 'text-current/25'} initial={reduceMotion ? false : { opacity: 0, scale: 0.55, rotate: -18 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ delay: reduceMotion ? 0 : starsDelay + index * 0.065, type: 'spring' as const, stiffness: 240, damping: 16 }} style={{ fontSize: 'clamp(.8rem,2vw,1.45rem)' }}>★</motion.span>)}</div>}
        </div>
        <p className={['review-reveal__text relative z-10 min-w-0 break-words [overflow-wrap:anywhere] text-pretty text-left font-brand font-semibold tracking-tight', dense ? 'whitespace-normal' : 'whitespace-pre-wrap', plan.size === 'large' ? 'text-[clamp(1.15rem,4vw,3.1rem)] leading-[1.17]' : plan.size === 'medium' ? 'text-[clamp(1rem,3vw,2.25rem)] leading-[1.25]' : 'text-[clamp(.88rem,2.2vw,1.6rem)] leading-[1.38]'].join(' ')}>
          <span className="sr-only">{text}</span>
          <span aria-hidden="true">{plan.segments.map((segment, index) => {
            const variant = reveal(segment.delay, segment.duration, segment.text);
            if (animation !== 'typewriter') {
              return segment.text.split(/(\s+)/u).map((word, part) => word.trim()
                ? <motion.span key={`${replayKey}-${index}-${part}`} className={`inline-block max-w-full align-baseline ${animation === 'handwritten' ? 'review-reveal__handwriting' : ''}`} {...variant}>{word}</motion.span>
                : word);
            }
            return <motion.span key={`${replayKey}-${index}`} initial={variant.initial} animate={variant.animate} transition={variant.transition}>{segment.text}{animation === 'typewriter' && !reduceMotion && index === plan.segments.length - 1 && <motion.i className="review-reveal__caret ml-0.5 inline-block h-[.9em] w-[.07em] bg-current align-middle" animate={{ opacity: [0, 1, 0] }} transition={{ delay: plan.duration - 1.4, duration: 0.7, repeat: 1 }} aria-hidden="true" />}</motion.span>;
          })}</span>
        </p>
        <motion.div aria-hidden="true" className="review-reveal__underline relative z-10 mt-2 h-0.5 w-14 origin-left rounded-full bg-amber-500 sm:h-1" initial={reduceMotion ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: reduceMotion ? 0 : plan.landingDelay, duration: reduceMotion ? 0 : 0.42, ease: [0.2, 0, 0, 1] }} onAnimationComplete={onComplete} />
        {(name || organization) && <motion.footer className="relative z-10 mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-left" initial={reduceMotion ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceMotion ? 0 : plan.attributionDelay, duration: reduceMotion ? 0 : 0.3 }}><span className="font-semibold">{name}</span>{organization && <span className="text-sm opacity-70">{organization}</span>}</motion.footer>}
        {message && <p className="relative z-10 mt-1 text-left text-sm italic opacity-75">“{message}”</p>}
      </motion.article>
    </div>
  );
}
