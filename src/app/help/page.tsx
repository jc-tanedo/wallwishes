'use client';

import React, { Suspense } from 'react';
import { IconButton, LoadingIndicator, TopAppBar } from 'm3-expressive-react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { HelpWikiContent } from '@/components/HelpWikiContent';
import { ThemeToggle } from '@/components/ThemeToggle';

function HelpPageInner() {
  const searchParams = useSearchParams();
  const topic = searchParams.get('topic')?.trim() || 'getting-started';

  return (
    <div className="flex min-h-screen flex-col">
      <TopAppBar
        variant="small"
        navigationIcon={
          <Link href="/">
            <IconButton
              type="button"
              variant="standard"
              aria-label="Back to Launcher"
              icon={<ArrowLeft className="h-5 w-5" />}
            />
          </Link>
        }
        title={
          <span className="flex items-center gap-2 font-brand font-bold">
            <BookOpen className="h-5 w-5 text-[var(--md-sys-color-primary)]" />
            <span>WallWishes Help &amp; Wiki</span>
          </span>
        }
        subtitle="Usage guide, event safety features & system limitations"
        actions={<ThemeToggle variant="standard" size="sm" />}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <HelpWikiContent defaultArticleId={topic} />
      </main>
    </div>
  );
}

export default function HelpPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <LoadingIndicator size={48} />
        </div>
      }
    >
      <HelpPageInner />
    </Suspense>
  );
}
