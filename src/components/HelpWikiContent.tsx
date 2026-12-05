'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Chip } from 'm3-expressive-react';
import { AlertCircle, BookOpen, Search } from 'lucide-react';
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  filterHelpArticles,
  type HelpCategory,
} from '@/lib/help-docs';

export function HelpWikiContent({
  defaultArticleId = 'getting-started',
  compact = false,
}: {
  defaultArticleId?: string;
  compact?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HelpCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(defaultArticleId);

  const filtered = useMemo(
    () => filterHelpArticles(query, category),
    [query, category]
  );

  useEffect(() => {
    setSelectedId(defaultArticleId);
  }, [defaultArticleId]);

  const activeArticle = useMemo(() => {
    return (
      filtered.find((a) => a.id === selectedId) ??
      filtered[0] ??
      HELP_ARTICLES.find((a) => a.id === selectedId) ??
      HELP_ARTICLES[0]
    );
  }, [filtered, selectedId]);

  return (
    <div className="flex flex-col gap-4 text-left">
      <div className="flex flex-col gap-3">
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--md-sys-color-on-surface-variant)]" />
          <input
            type="search"
            aria-label="Search documentation"
            placeholder="Search features, limits, offline queue, PIN lock..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          <Chip
            type="button"
            variant="filter"
            label="All Topics"
            selected={category === 'all'}
            onChange={() => setCategory('all')}
          />
          {HELP_CATEGORIES.map((cat) => (
            <Chip
              key={cat.id}
              type="button"
              variant="filter"
              label={cat.label}
              selected={category === cat.id}
              onChange={() => setCategory(cat.id)}
            />
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] p-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
          No help articles matched “{query}”. Try clearing the filter or searching another term.
        </div>
      ) : (
        <div
          className={[
            'grid gap-4',
            compact ? 'md:grid-cols-[220px_minmax(0,1fr)]' : 'lg:grid-cols-[280px_minmax(0,1fr)]',
          ].join(' ')}
        >
          <nav
            aria-label="Help topics"
            className="flex flex-row gap-1.5 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"
          >
            {filtered.map((article) => {
              const selected = activeArticle.id === article.id;
              return (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => setSelectedId(article.id)}
                  className={[
                    'shrink-0 rounded-2xl px-3.5 py-2.5 text-left text-sm transition-colors',
                    selected
                      ? 'bg-[var(--md-sys-color-primary-container)] font-semibold text-[var(--md-sys-color-on-primary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]',
                  ].join(' ')}
                >
                  <div className="truncate">{article.title}</div>
                </button>
              );
            })}
          </nav>

          <article
            className={[
              'flex flex-col gap-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-5',
              compact ? 'max-h-[55vh] overflow-y-auto' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <header className="space-y-1 border-b border-[var(--md-sys-color-outline-variant)] pb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>
                  {HELP_CATEGORIES.find((c) => c.id === activeArticle.category)?.label ?? 'Guide'}
                </span>
              </div>
              <h2 className="font-brand text-xl font-bold text-[var(--md-sys-color-on-surface)]">
                {activeArticle.title}
              </h2>
              <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
                {activeArticle.summary}
              </p>
            </header>

            <div className="flex flex-col gap-5">
              {activeArticle.sections.map((section) => (
                <section key={section.heading} className="space-y-2">
                  <h3 className="font-brand text-sm font-bold uppercase tracking-wide text-[var(--md-sys-color-on-surface)]">
                    {section.heading}
                  </h3>
                  <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                  {section.note && (
                    <div className="mt-2 flex items-start gap-2.5 rounded-xl bg-[var(--md-sys-color-secondary-container)]/70 p-3 text-xs leading-relaxed text-[var(--md-sys-color-on-secondary-container)]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{section.note}</span>
                    </div>
                  )}
                </section>
              ))}
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
