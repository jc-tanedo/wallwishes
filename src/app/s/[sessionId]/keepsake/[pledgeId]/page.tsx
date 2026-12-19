'use client';

import React, { useMemo, useState } from 'react';
import { Button, Card, LoadingIndicator, TopAppBar, useSnackbar } from 'm3-expressive-react';
import { ArrowLeft, Download, Monitor, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';
import { buildKeepsakeCardSvg } from '@/lib/keepsake';
import { downloadKeepsakePng, shareKeepsakePng } from '@/lib/keepsake-client';
import { useKeepsakeScreen } from '@/lib/live-session/react';
import { withBasePath } from '@/lib/url';

export default function PledgeKeepsakePage() {
  const params = useParams<{ sessionId: string; pledgeId: string }>();
  const { sessionId, pledgeId } = params;
  const { show } = useSnackbar();
  const [busy, setBusy] = useState(false);
  const { session, pledge, loading, errorMsg, theme: mode, actions } = useKeepsakeScreen(sessionId, pledgeId);

  const cardPreviewUrl = useMemo(() => {
    if (!session || !pledge) return '';
    const svg = buildKeepsakeCardSvg(session, pledge, mode);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [session, pledge, mode]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <LoadingIndicator size={52} />
        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          Loading your pledge keepsake…
        </p>
      </div>
    );
  }

  if (errorMsg || !session || !pledge) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-brand text-2xl font-bold">Keepsake Unavailable</h1>
        <p className="max-w-md text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {errorMsg || 'This pledge keepsake could not be found.'}
        </p>
        <Link href={`/s/${sessionId}/showcase`}>
          <Button variant="filled" startIcon={<ArrowLeft className="h-4 w-4" />}>
            View Showcase Wall
          </Button>
        </Link>
      </div>
    );
  }

  const handleShare = async () => {
    setBusy(true);
    try {
      const outcome = await shareKeepsakePng(session, pledge, mode);
      void show(outcome === 'shared' ? 'Ready to share!' : 'Keepsake PNG downloaded');
    } catch {
      void show('Could not prepare keepsake PNG');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPng = async () => {
    setBusy(true);
    try {
      await downloadKeepsakePng(session, pledge, mode);
      void show('Keepsake PNG downloaded');
    } catch {
      void show('Could not download keepsake PNG');
    } finally {
      setBusy(false);
    }
  };

  const svgSignatureUrl = withBasePath(
    `/api/sessions/${session.id}/pledges/${pledge.id}/${session.submission_type === 'textarea' ? 'artwork' : 'signature'}?format=svg`
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--md-sys-color-surface)]">
      <TopAppBar
        variant="small"
        title={session.title}
        subtitle={session.submission_type === 'textarea' ? 'Digital Review Keepsake' : 'Digital Pledge Keepsake'}
        actions={<ThemeToggle variant="standard" size="sm" onChange={actions.changeTheme} />}
      />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <Card
          variant="elevated"
          className="w-full max-w-4xl overflow-hidden rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] p-3 sm:p-5"
        >
          {cardPreviewUrl && (
            <div className="aspect-video w-full overflow-hidden rounded-2xl shadow-md">
              <img
                src={cardPreviewUrl}
                alt={`${session.title} pledge keepsake card`}
                className="h-full w-full object-contain"
              />
            </div>
          )}
        </Card>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            variant="filled"
            disabled={busy}
            onClick={() => void handleShare()}
            startIcon={<Share2 className="h-4 w-4" />}
          >
            Share Card
          </Button>

          <Button
            type="button"
            variant="tonal"
            disabled={busy}
            onClick={() => void handleDownloadPng()}
            startIcon={<Download className="h-4 w-4" />}
          >
            Download PNG
          </Button>

          <a href={svgSignatureUrl} download>
            <Button type="button" variant="outlined" startIcon={<Download className="h-4 w-4" />}>
              {session.submission_type === 'textarea' ? 'Review SVG' : 'Signature SVG'}
            </Button>
          </a>
        </div>

        <Link href={`/s/${session.id}/showcase`}>
          <Button type="button" variant="text" startIcon={<Monitor className="h-4 w-4" />}>
            View Live Big Screen Wall
          </Button>
        </Link>
      </main>
    </div>
  );
}
