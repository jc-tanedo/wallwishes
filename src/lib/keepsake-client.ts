import {
  KEEPSAKE_HEIGHT,
  KEEPSAKE_WIDTH,
  buildKeepsakeCardSvg,
} from './keepsake';
import type { PledgePublic, SessionPublic, ThemeMode } from './types';

function safeSlug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'pledge';
}

export function buildKeepsakeFilename(session: SessionPublic, pledge: PledgePublic): string {
  const displayName = session.show_pledge_names ? pledge.name : 'keepsake';
  return `${safeSlug(session.title)}-${safeSlug(displayName || 'keepsake')}-keepsake.png`;
}

export async function renderKeepsakePngBlob(
  session: SessionPublic,
  pledge: PledgePublic,
  theme: ThemeMode = session.default_theme
): Promise<Blob> {
  const svg = buildKeepsakeCardSvg(session, pledge, theme);
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to load keepsake SVG'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = KEEPSAKE_WIDTH;
    canvas.height = KEEPSAKE_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas rendering context unavailable');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    if (!pngBlob) {
      throw new Error('Failed to encode keepsake PNG');
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadKeepsakePng(
  session: SessionPublic,
  pledge: PledgePublic,
  theme: ThemeMode = session.default_theme
): Promise<void> {
  const blob = await renderKeepsakePngBlob(session, pledge, theme);
  triggerBlobDownload(blob, buildKeepsakeFilename(session, pledge));
}

export async function shareKeepsakePng(
  session: SessionPublic,
  pledge: PledgePublic,
  theme: ThemeMode = session.default_theme
): Promise<'shared' | 'downloaded'> {
  const blob = await renderKeepsakePngBlob(session, pledge, theme);
  const filename = buildKeepsakeFilename(session, pledge);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: 'image/png' });
    const canShareFiles =
      typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
    if (canShareFiles) {
      try {
        await navigator.share({
          files: [file],
          title: session.title,
          text:
            session.engagement_config?.keepsake_headline ||
            (session.submission_type === 'textarea'
              ? `I shared a review of ${session.title}!`
              : `I signed ${session.title}!`),
        });
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return 'shared';
        }
      }
    }
  }

  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
