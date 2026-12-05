'use client';

import React, { useState } from 'react';
import { Button, Dialog, IconButton, Tooltip } from 'm3-expressive-react';
import { ExternalLink, HelpCircle } from 'lucide-react';
import Link from 'next/link';
import { HelpWikiContent } from './HelpWikiContent';

export function HelpWikiButton({
  defaultArticleId = 'getting-started',
  variant = 'standard',
  size = 'sm',
}: {
  defaultArticleId?: string;
  variant?: 'standard' | 'filled' | 'tonal' | 'outlined';
  size?: 'xs' | 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Tooltip text="Help & Usage Guide">
        <IconButton
          type="button"
          variant={variant}
          size={size}
          aria-label="Help & Usage Guide"
          onClick={() => setOpen(true)}
          icon={<HelpCircle className="h-5 w-5" />}
        />
      </Tooltip>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="WallWishes Help & Operations Guide"
        style={
          {
            '--md-dialog-container-max-width': '920px',
            '--md-dialog-container-min-width': '320px',
          } as React.CSSProperties
        }
        actions={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Link
              href={`/help?topic=${encodeURIComponent(defaultArticleId)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <Button type="button" variant="text" startIcon={<ExternalLink className="h-4 w-4" />}>
                Open Full Guide
              </Button>
            </Link>
            <Button type="button" variant="filled" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        }
      >
        <HelpWikiContent defaultArticleId={defaultArticleId} compact />
      </Dialog>
    </>
  );
}
