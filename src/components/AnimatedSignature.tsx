'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { SignatureStrokeData } from '@/lib/types';

export interface AnimatedSignatureProps {
  strokeData: SignatureStrokeData;
  animate?: boolean;
  className?: string;
  inkColor?: string;
}

export function AnimatedSignature({
  strokeData,
  animate = false,
  className = '',
  inkColor = '#111827',
}: AnimatedSignatureProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animate && !prefersReducedMotion;
  const paths = strokeData.paths || [];
  const viewBox = strokeData.viewBox || '0 0 800 320';
  const strokeStep = paths.length > 0 ? Math.min(0.14, 1.4 / paths.length) : 0.1;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      fill="none"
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
              duration: 0.34,
              delay: idx * strokeStep,
              ease: [0.2, 0, 0, 1],
            }}
          />
        ) : (
          <path key={idx} d={d} fill={inkColor} />
        )
      )}
    </svg>
  );
}
