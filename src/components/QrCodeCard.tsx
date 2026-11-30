'use client';

import React, { useEffect, useState } from 'react';
import { Button, Card, IconButton, Tooltip, useSnackbar } from 'm3-expressive-react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import QRCode from 'qrcode';

export interface QrCodeCardProps {
  title: string;
  description: string;
  url: string;
  filename: string;
  badge?: string;
  accentWarning?: string;
}

export function QrCodeCard({
  title,
  description,
  url,
  filename,
  badge,
  accentWarning,
}: QrCodeCardProps) {
  const { show } = useSnackbar();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!url) return;
    QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: { dark: '#111827', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        // Ignore QR generation error
      });
    return () => {
      active = false;
    };
  }, [url]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      void show(`${title} link copied`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      void show('Unable to copy link');
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <Card
      variant="outlined"
      className="flex flex-col justify-between gap-3 rounded-[24px] p-4 bg-[var(--md-sys-color-surface-container-low)]"
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[var(--md-sys-color-on-surface)]">
              {title}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {description}
            </p>
          </div>
          {badge && (
            <span className="shrink-0 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--md-sys-color-on-secondary-container)]">
              {badge}
            </span>
          )}
        </div>

        <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-black/10">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${title} QR code`}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="h-full w-full animate-pulse rounded-xl bg-neutral-200" />
          )}
        </div>

        {accentWarning && (
          <p className="rounded-xl bg-[var(--md-sys-color-error-container)] px-3 py-1.5 text-[11px] font-medium text-[var(--md-sys-color-on-error-container)]">
            {accentWarning}
          </p>
        )}

        <div className="rounded-xl bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-[11px] font-mono text-[var(--md-sys-color-on-surface-variant)] break-all">
          {url}
        </div>
      </div>

      <div className="flex items-center justify-between gap-1.5 pt-1">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="tonal"
            size="xs"
            onClick={handleCopy}
            startIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>

          <Button
            type="button"
            variant="outlined"
            size="xs"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            startIcon={<Download className="h-3.5 w-3.5" />}
          >
            QR PNG
          </Button>
        </div>

        <Tooltip text={`Open ${title}`}>
          <IconButton
            type="button"
            variant="standard"
            size="xs"
            aria-label={`Open ${title}`}
            onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
            icon={<ExternalLink className="h-4 w-4" />}
          />
        </Tooltip>
      </div>
    </Card>
  );
}
