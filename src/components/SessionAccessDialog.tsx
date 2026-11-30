'use client';

import React, { useState } from 'react';
import { Button, Dialog, IconButton, useSnackbar } from 'm3-expressive-react';
import { Check, Copy, Download, Monitor, PenTool, Shield, Sparkles } from 'lucide-react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { buildPublicUrl } from '@/lib/url';
import type { SessionPublic } from '@/lib/types';
import { QrCodeCard } from './QrCodeCard';

export interface SessionAccessDialogProps {
  open: boolean;
  onClose: () => void;
  session: SessionPublic;
  adminToken: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function downloadSessionAccessCardPng(
  session: SessionPublic,
  origin: string,
  adminToken: string
): Promise<void> {
  const pledgeUrl = buildPublicUrl(origin, `/s/${session.id}/pledge`);
  const showcaseUrl = buildPublicUrl(origin, `/s/${session.id}/showcase`);
  const adminUrl = buildPublicUrl(origin, `/s/${session.id}/admin?token=${adminToken}`);

  const [qrPledge, qrShowcase, qrAdmin] = await Promise.all([
    QRCode.toDataURL(pledgeUrl, { width: 320, margin: 2 }),
    QRCode.toDataURL(showcaseUrl, { width: 320, margin: 2 }),
    QRCode.toDataURL(adminUrl, { width: 320, margin: 2 }),
  ]);

  const [img1, img2, img3] = await Promise.all([
    loadImage(qrPledge),
    loadImage(qrShowcase),
    loadImage(qrAdmin),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = 1320;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Clean light backdrop
  ctx.fillStyle = '#F8F7FC';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header band
  ctx.fillStyle = session.seed_color || '#4A3B8C';
  ctx.fillRect(0, 0, canvas.width, 150);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px sans-serif';
  ctx.fillText(session.title.slice(0, 48), 52, 72);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '500 22px sans-serif';
  ctx.fillText(`Session ID: ${session.id}   •   Save this card to resume anytime`, 52, 114);

  const cards = [
    { label: 'Pledge Kiosk', sub: 'For guests & tablet stands', img: img1, note: 'Public' },
    { label: 'Big Screen Showcase', sub: 'For LED wall / projector', img: img2, note: 'Public' },
    { label: 'Organizer Admin', sub: 'Exports, moderation & settings', img: img3, note: 'Private' },
  ];

  cards.forEach((c, idx) => {
    const x = 52 + idx * 412;
    const y = 196;
    const w = 392;
    const h = 490;

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#D9D5E6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1D1B20';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(c.label, x + 28, y + 48);

    ctx.fillStyle = '#5F5B6B';
    ctx.font = '400 16px sans-serif';
    ctx.fillText(c.sub, x + 28, y + 76);

    ctx.drawImage(c.img, x + 46, y + 104, 300, 300);

    ctx.fillStyle = c.note === 'Private' ? '#9B2C4A' : '#1B6B50';
    ctx.font = '700 15px sans-serif';
    ctx.fillText(
      c.note === 'Private' ? 'KEEP PRIVATE — CONTAINS ADMIN KEY' : 'SHAREABLE WITH EVENT GUESTS',
      x + 28,
      y + 448
    );
  });

  ctx.fillStyle = '#5F5B6B';
  ctx.font = '400 15px sans-serif';
  ctx.fillText(`Admin URL: ${adminUrl}`, 52, 728);

  const pngUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = pngUrl;
  a.download = `wallwishes-${session.id}-access-card.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function SessionAccessDialog({
  open,
  onClose,
  session,
  adminToken,
}: SessionAccessDialogProps) {
  const { show } = useSnackbar();
  const [copiedId, setCopiedId] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pledgeUrl = origin ? buildPublicUrl(origin, `/s/${session.id}/pledge`) : '';
  const showcaseUrl = origin ? buildPublicUrl(origin, `/s/${session.id}/showcase`) : '';
  const adminUrl = origin
    ? buildPublicUrl(origin, `/s/${session.id}/admin?token=${adminToken}`)
    : '';

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(session.id);
      setCopiedId(true);
      void show('Session ID copied');
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      void show('Failed to copy Session ID');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<Sparkles className="h-6 w-6" />}
      title={`Session Ready — ${session.title}`}
      style={
        {
          '--md-dialog-container-max-width': '980px',
          '--md-dialog-container-min-width': '320px',
        } as React.CSSProperties
      }
      actions={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button
            type="button"
            variant="tonal"
            onClick={() => {
              if (origin) {
                void downloadSessionAccessCardPng(session, origin, adminToken);
                void show('Session access card downloaded');
              }
            }}
            startIcon={<Download className="h-4 w-4" />}
          >
            Save Access Card (PNG)
          </Button>
          <Button type="button" variant="filled" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--md-sys-color-primary-container)] px-4 py-2.5 text-[var(--md-sys-color-on-primary-container)]">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider opacity-80">
              Saved Session ID (No Login Required)
            </div>
            <div className="font-mono text-2xl font-extrabold tracking-widest">
              {session.id}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              type="button"
              variant="filled"
              size="sm"
              aria-label="Copy Session ID"
              onClick={handleCopyId}
              icon={copiedId ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <QrCodeCard
            title="Pledge Kiosk"
            description="Open on touch kiosks or share with attendees"
            url={pledgeUrl}
            filename={`wallwishes-${session.id}-kiosk-qr.png`}
            badge="Public"
          />
          <QrCodeCard
            title="Big Screen Showcase"
            description="Open fullscreen on the event LED wall or projector"
            url={showcaseUrl}
            filename={`wallwishes-${session.id}-showcase-qr.png`}
            badge="Public"
          />
          <QrCodeCard
            title="Admin Console"
            description="Moderate pledges, configure wall, & export Excel/CSV/ZIP"
            url={adminUrl}
            filename={`wallwishes-${session.id}-admin-qr.png`}
            badge="Private"
            accentWarning="Save this private URL or QR — it holds your Admin key."
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href={`/s/${session.id}/pledge`} target="_blank" rel="noopener noreferrer">
            <Button type="button" variant="filled" startIcon={<PenTool className="h-4 w-4" />}>
              Open Pledge Kiosk
            </Button>
          </Link>
          <Link href={`/s/${session.id}/showcase`} target="_blank" rel="noopener noreferrer">
            <Button type="button" variant="tonal" startIcon={<Monitor className="h-4 w-4" />}>
              Open Big Screen
            </Button>
          </Link>
          <Link href={`/s/${session.id}/admin?token=${encodeURIComponent(adminToken)}`} target="_blank" rel="noopener noreferrer">
            <Button type="button" variant="outlined" startIcon={<Shield className="h-4 w-4" />}>
              Open Admin Console
            </Button>
          </Link>
        </div>
      </div>
    </Dialog>
  );
}
