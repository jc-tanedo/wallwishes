'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { SignatureStrokeData } from '@/lib/types';
import type { SignatureAnimationStyle } from '@/lib/wall-styles';

export interface AnimatedSignatureProps {
  strokeData: SignatureStrokeData;
  animate?: boolean;
  animationStyle?: SignatureAnimationStyle;
  className?: string;
  inkColor?: string;
}

const STROKE_STYLE_TIMINGS: Record<
  SignatureAnimationStyle,
  {
    maxStep: number;
    totalSpan: number;
    duration: number;
    ease: [number, number, number, number];
    glow?: string;
  }
> = {
  default: { maxStep: 0.14, totalSpan: 1.4, duration: 0.34, ease: [0.2, 0, 0, 1] },
  calligraphy: { maxStep: 0.17, totalSpan: 1.7, duration: 0.44, ease: [0.22, 1, 0.36, 1] },
  foil: {
    maxStep: 0.16,
    totalSpan: 1.5,
    duration: 0.42,
    ease: [0.16, 1, 0.3, 1],
    glow: 'drop-shadow(0 0 8px rgba(245, 215, 127, 0.36))',
  },
  plotter: {
    maxStep: 0.085,
    totalSpan: 0.9,
    duration: 0.22,
    ease: [0.19, 1, 0.22, 1],
    glow: 'drop-shadow(0 0 6px rgba(147, 210, 255, 0.42))',
  },
};

export function AnimatedSignature({
  strokeData,
  animate = false,
  animationStyle = 'default',
  className = '',
  inkColor = '#111827',
}: AnimatedSignatureProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animate && !prefersReducedMotion;
  const paths = strokeData.paths || [];
  const viewBox = strokeData.viewBox || '0 0 800 320';
  const timing = STROKE_STYLE_TIMINGS[animationStyle];
  const strokeStep = paths.length > 0 ? Math.min(timing.maxStep, timing.totalSpan / paths.length) : 0.1;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      style={timing.glow ? { filter: timing.glow } : undefined}
      className={className}
      aria-hidden="true"
    >
      {paths.map((d, idx) =>
        shouldAnimate ? (
          <motion.path
            key={idx}
            d={d}
            fill={inkColor}
            initial={{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }}
            animate={{ opacity: 1, clipPath: 'inset(0 0% 0 0)' }}
            transition={{
              duration: timing.duration,
              delay: idx * strokeStep,
              ease: timing.ease,
            }}
          />
        ) : (
          <path key={idx} d={d} fill={inkColor} />
        )
      )}
    </svg>
  );
}
