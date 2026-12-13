'use client';

import React, { useEffect, useState } from 'react';
import { Button, Dialog } from 'm3-expressive-react';
import { Check, Palette, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  WALL_STYLE_OPTIONS,
  getWallStyleOption,
  type WallLayoutMode,
  type WallStyle,
} from '@/lib/types';
import { getWallStyle, getWallStyleAnimation } from '@/lib/wall-styles';

const MINI_SIGNATURE_PATHS = [
  'M 6 16 Q 16 4 28 14 T 54 10',
  'M 8 15 C 16 5 24 20 34 10 T 54 13',
  'M 6 13 C 14 20 22 4 32 14 C 40 20 48 6 55 12',
  'M 7 17 Q 20 5 30 15 T 53 9',
];

const COLLAGE_TILTS = [-4, 3, 2, -3];

export function WallStyleThumbnail({
  style,
  layout = 'grid',
  compact = false,
  animatePreview = false,
  className = '',
}: {
  style: WallStyle;
  layout?: WallLayoutMode;
  compact?: boolean;
  animatePreview?: boolean;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const styleSpec = getWallStyle(style);
  const styleAnim = getWallStyleAnimation(style, Boolean(reduceMotion));
  const cardIds = compact ? ['0', '1'] : ['0', '1', '2', '3'];
  const needsTopInset = style === 'pegboard' || style === 'plaques' || style === 'corkboard';

  return (
    <div
      style={styleSpec ? { background: styleSpec.boardBackground } : undefined}
      className={[
        'relative flex flex-col justify-center overflow-hidden border border-[var(--md-sys-color-outline-variant)]/80',
        !styleSpec && 'bg-[var(--md-sys-color-surface)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={compact ? 'grid h-full grid-cols-2 gap-1 p-1.5' : 'grid h-full grid-cols-2 gap-2 p-2.5'}>
        {cardIds.map((id, idx) => {
          const baseTilt =
            layout === 'collage'
              ? COLLAGE_TILTS[idx % COLLAGE_TILTS.length]
              : styleSpec
                ? styleSpec.tilt(id)
                : 0;
          const { transition: highlightTransition, ...highlightTarget } =
            styleAnim.cardHighlight(baseTilt);
          const shouldAnimate = animatePreview && !reduceMotion;

          return (
            <motion.div
              key={`${id}-${shouldAnimate ? 'play' : 'rest'}`}
              initial={shouldAnimate ? { opacity: 0.9, y: -3, rotate: baseTilt - 2 } : false}
              animate={
                shouldAnimate
                  ? highlightTarget
                  : { opacity: 1, x: 0, y: 0, scale: 1, rotate: baseTilt }
              }
              transition={
                shouldAnimate
                  ? highlightTransition
                  : { duration: 0.25 }
              }
              style={{
                background: styleSpec ? styleSpec.cardBackground(id) : undefined,
                transformOrigin: styleAnim.transformOrigin,
                filter: styleSpec ? styleSpec.cardFilter : undefined,
              }}
              className={[
                'relative flex min-h-0 flex-col items-center justify-center overflow-hidden',
                !styleSpec &&
                  'rounded-md border border-[var(--md-sys-color-outline-variant)] bg-white shadow-2xs',
                compact
                  ? needsTopInset
                    ? 'px-1 pt-1.5 pb-0.5'
                    : 'p-1'
                  : needsTopInset
                    ? 'px-2 pt-3 pb-1.5'
                    : style === 'guestbook'
                      ? 'py-2 pl-2 pr-3'
                      : 'p-2',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {shouldAnimate && styleAnim.overlayEffect !== 'none' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
                >
                  <div
                    className={
                      styleAnim.overlayEffect === 'gold-sheen'
                        ? 'wall-fx-sheen'
                        : styleAnim.overlayEffect === 'blueprint-scan'
                          ? 'wall-fx-scan'
                          : 'wall-fx-parchment'
                    }
                  />
                </div>
              )}
              <svg
                viewBox="0 0 60 24"
                className={compact ? 'h-3.5 w-full' : 'h-6 w-full'}
                fill="none"
                aria-hidden="true"
              >
                <path
                  d={MINI_SIGNATURE_PATHS[idx % MINI_SIGNATURE_PATHS.length]}
                  stroke={styleSpec ? styleSpec.inkColor : '#111827'}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
              {!compact && (
                <span
                  aria-hidden="true"
                  style={{
                    backgroundColor: styleSpec ? styleSpec.nameColor : '#475569',
                  }}
                  className="mt-1 h-1 w-9 rounded-full opacity-55"
                />
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function WallStyleGalleryDialog({
  open,
  value,
  wallLayout = 'grid',
  onSelect,
  onClose,
}: {
  open: boolean;
  value: WallStyle;
  wallLayout?: WallLayoutMode;
  onSelect: (style: WallStyle) => void;
  onClose: () => void;
}) {
  const [draftStyle, setDraftStyle] = useState<WallStyle>(value);
  const [hoveredStyle, setHoveredStyle] = useState<WallStyle | null>(null);

  useEffect(() => {
    if (open) {
      setDraftStyle(value);
      setHoveredStyle(null);
    }
  }, [open, value]);

  const draftOption = getWallStyleOption(draftStyle);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<Palette className="h-6 w-6" />}
      title="Showcase Wall Style Gallery"
      style={
        {
          '--md-dialog-container-max-width': '920px',
          '--md-dialog-container-min-width': '320px',
        } as React.CSSProperties
      }
      actions={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="hidden items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)] sm:flex">
            <span className="font-semibold text-[var(--md-sys-color-on-surface)]">
              {draftOption.label}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--md-sys-color-on-secondary-container)]">
              <Sparkles className="h-3 w-3" />
              {draftOption.animationLabel}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="text" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="filled"
              onClick={() => {
                onSelect(draftStyle);
                onClose();
              }}
            >
              Apply {draftOption.label}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
          Choose a board surface and card style for Showcase and poster exports. Hover or select a card to preview its reveal motion.
        </p>

        <div
          role="radiogroup"
          aria-label="Showcase wall styles"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {WALL_STYLE_OPTIONS.map((opt) => {
            const isSelected = draftStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-autofocus={isSelected ? '' : undefined}
                onClick={() => setDraftStyle(opt.value)}
                onDoubleClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
                onMouseEnter={() => setHoveredStyle(opt.value)}
                onMouseLeave={() => setHoveredStyle((prev) => (prev === opt.value ? null : prev))}
                onFocus={() => setHoveredStyle(opt.value)}
                onBlur={() => setHoveredStyle((prev) => (prev === opt.value ? null : prev))}
                className={[
                  'group relative flex flex-col overflow-hidden rounded-2xl border text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]',
                  isSelected
                    ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)]/35 ring-2 ring-[var(--md-sys-color-primary)] shadow-sm'
                    : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:border-[var(--md-sys-color-outline)] hover:bg-[var(--md-sys-color-surface-container-low)]',
                ].join(' ')}
              >
                <div className="relative p-2.5 pb-0">
                  <WallStyleThumbnail
                    style={opt.value}
                    layout={wallLayout}
                    animatePreview={isSelected || hoveredStyle === opt.value}
                    className="aspect-[16/10] w-full rounded-xl shadow-xs"
                  />
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-4 right-4 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-sm"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-1 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-brand text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                      {opt.label}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[10px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                      <Sparkles className="h-2.5 w-2.5" />
                      {opt.animationLabel}
                    </span>
                  </div>
                  <p className="text-xs leading-snug text-[var(--md-sys-color-on-surface-variant)]">
                    {opt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
