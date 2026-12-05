'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface DisclosureSectionProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  summaryBadge?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

export function DisclosureSection({
  icon,
  title,
  description,
  summaryBadge,
  open,
  onToggle,
  children,
}: DisclosureSectionProps) {
  return (
    <div className="rounded-[22px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] transition-colors">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[22px] px-4 py-3.5 text-left transition-colors hover:bg-[var(--md-sys-color-surface-container)]/60 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="truncate font-brand text-sm font-bold text-[var(--md-sys-color-on-surface)] sm:text-base">
              {title}
            </div>
            {description && (
              <div className="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {description}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {summaryBadge && (
            <span className="hidden rounded-full bg-[var(--md-sys-color-primary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--md-sys-color-on-primary-container)] sm:inline-block">
              {summaryBadge}
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className={[
              'h-4 w-4 text-[var(--md-sys-color-on-surface-variant)] transition-transform duration-200',
              open ? 'rotate-180' : '',
            ].join(' ')}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-4 border-t border-[var(--md-sys-color-outline-variant)]/60 p-4">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
