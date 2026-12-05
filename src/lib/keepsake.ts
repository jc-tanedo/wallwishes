import { generateColorScheme } from 'm3-expressive-react';
import { formatHashtag } from './engagement';
import { escapeXml, fitSignatureSvg, truncateText } from './signature-vector';
import type { PledgePublic, SessionPublic, ThemeMode } from './types';

function splitMessageLines(message: string, maxCharsPerLine = 48): [string, string] {
  const words = message.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['', ''];

  let line1 = '';
  let idx = 0;
  while (idx < words.length) {
    const candidate = line1 ? `${line1} ${words[idx]}` : words[idx];
    if (candidate.length > maxCharsPerLine && line1) break;
    line1 = candidate;
    idx += 1;
  }
  const rest = words.slice(idx).join(' ');
  const line2 = rest ? truncateText(rest, maxCharsPerLine) : '';
  return [truncateText(line1, maxCharsPerLine), line2];
}

export function buildKeepsakeCardSvg(
  session: SessionPublic,
  pledge: PledgePublic,
  theme: ThemeMode = session.default_theme
): string {
  const scheme = generateColorScheme({
    seedColor: session.seed_color,
    mode: theme,
    variant: 'expressive',
  });

  const width = 1080;
  const height = 1350;

  const surfaceBg = theme === 'dark' ? scheme['surface'] : scheme['surface-container-lowest'];
  const headerStart = theme === 'dark' ? scheme['primary-container'] : scheme['primary'];
  const headerEnd = theme === 'dark' ? scheme['secondary-container'] : scheme['secondary'];
  const cardSurface = theme === 'dark' ? scheme['surface-container-high'] : '#FFFFFF';
  const accentPill = theme === 'dark' ? scheme['primary'] : scheme['primary-container'];
  const accentPillText = theme === 'dark' ? scheme['on-primary'] : scheme['on-primary-container'];
  const textPrimary = scheme['on-surface'];
  const textMuted = scheme['on-surface-variant'];
  const borderColor = scheme['outline-variant'];

  const hashtag = formatHashtag(session.engagement_config?.keepsake_hashtag ?? '');
  const headline =
    session.engagement_config?.keepsake_headline?.trim() || 'I signed the pledge wall!';
  const displayName =
    session.show_pledge_names && pledge.name?.trim()
      ? pledge.name.trim().toUpperCase()
      : '';
  const displayOrg = pledge.organization?.trim() || '';
  const displayMsg = pledge.message?.trim() || '';

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <defs>`,
    `    <linearGradient id="keepsakeGrad" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `      <stop offset="0%" stop-color="${headerStart}" />`,
    `      <stop offset="100%" stop-color="${headerEnd}" />`,
    `    </linearGradient>`,
    `  </defs>`,
    `  <rect width="${width}" height="${height}" fill="${surfaceBg}" />`,
    `  <rect x="0" y="0" width="${width}" height="470" fill="url(#keepsakeGrad)" />`,
    `  <circle cx="960" cy="80" r="190" fill="${scheme['tertiary']}" fill-opacity="0.16" />`,
    `  <circle cx="110" cy="400" r="150" fill="${scheme['surface']}" fill-opacity="0.12" />`,
  ];

  // Outer elevated keepsake panel
  parts.push(
    `  <rect x="64" y="64" width="${width - 128}" height="${height - 128}" rx="44" fill="${cardSurface}" stroke="${borderColor}" stroke-width="2" />`
  );

  // Header branding inside panel
  let titleY = 164;
  if (session.logo_data_url) {
    parts.push(
      `  <rect x="${width / 2 - 52}" y="106" width="104" height="104" rx="26" fill="#FFFFFF" stroke="${borderColor}" stroke-width="1.5" />`,
      `  <image href="${escapeXml(session.logo_data_url)}" x="${width / 2 - 40}" y="118" width="80" height="80" preserveAspectRatio="xMidYMid meet" />`
    );
    titleY = 252;
  }

  // Pill headline
  parts.push(
    `  <rect x="${width / 2 - 230}" y="${titleY - 40}" width="460" height="52" rx="26" fill="${accentPill}" />`,
    `  <text x="${width / 2}" y="${titleY - 7}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="22" letter-spacing="0.4" fill="${accentPillText}">${escapeXml(truncateText(headline, 36))}</text>`
  );

  const eventTitleY = titleY + 60;
  parts.push(
    `  <text x="${width / 2}" y="${eventTitleY}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="40" fill="${textPrimary}">${escapeXml(truncateText(session.title, 34))}</text>`
  );

  if (session.subtitle?.trim()) {
    parts.push(
      `  <text x="${width / 2}" y="${eventTitleY + 40}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="500" font-size="22" fill="${textMuted}">${escapeXml(truncateText(session.subtitle.trim(), 52))}</text>`
    );
  }

  // White paper signature frame
  const sigCardX = 124;
  const sigCardY = eventTitleY + 76;
  const sigCardW = width - 248;
  const sigCardH = 420;

  parts.push(
    `  <rect x="${sigCardX}" y="${sigCardY}" width="${sigCardW}" height="${sigCardH}" rx="32" fill="#FFFFFF" stroke="${borderColor}" stroke-width="2" />`
  );

  const sigPadX = 48;
  const sigPadY = 40;
  const sigBoxW = sigCardW - sigPadX * 2;
  const sigBoxH = sigCardH - sigPadY * 2;
  parts.push(fitSignatureSvg(pledge.signature_strokes, {
    x: sigCardX + sigPadX, y: sigCardY + sigPadY, width: sigBoxW, height: sigBoxH,
  }, '#111827'));

  // Signer details under signature box
  let cursorY = sigCardY + sigCardH + 62;
  if (displayName) {
    parts.push(
      `  <text x="${width / 2}" y="${cursorY}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="32" letter-spacing="1.2" fill="${textPrimary}">${escapeXml(truncateText(displayName, 32))}</text>`
    );
    cursorY += 42;
  }

  if (displayOrg) {
    parts.push(
      `  <text x="${width / 2}" y="${cursorY}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="500" font-size="22" fill="${textMuted}">${escapeXml(truncateText(displayOrg, 44))}</text>`
    );
    cursorY += 44;
  }

  if (displayMsg) {
    const [line1, line2] = splitMessageLines(`“${displayMsg}”`, 46);
    cursorY += 8;
    parts.push(
      `  <text x="${width / 2}" y="${cursorY}" text-anchor="middle" font-family="Roboto, sans-serif" font-style="italic" font-weight="400" font-size="23" fill="${textPrimary}">${escapeXml(line1)}</text>`
    );
    if (line2) {
      parts.push(
        `  <text x="${width / 2}" y="${cursorY + 32}" text-anchor="middle" font-family="Roboto, sans-serif" font-style="italic" font-weight="400" font-size="23" fill="${textPrimary}">${escapeXml(line2)}</text>`
      );
    }
  } else if (session.pledge_statement?.trim()) {
    const [line1, line2] = splitMessageLines(`“${session.pledge_statement.trim()}”`, 50);
    cursorY += 8;
    parts.push(
      `  <text x="${width / 2}" y="${cursorY}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="400" font-size="21" fill="${textMuted}">${escapeXml(line1)}</text>`
    );
    if (line2) {
      parts.push(
        `  <text x="${width / 2}" y="${cursorY + 30}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="400" font-size="21" fill="${textMuted}">${escapeXml(line2)}</text>`
      );
    }
  }

  // Footer bar
  const footerLineY = height - 178;
  parts.push(
    `  <line x1="140" y1="${footerLineY}" x2="${width - 140}" y2="${footerLineY}" stroke="${borderColor}" stroke-width="1.5" />`
  );

  if (hashtag) {
    parts.push(
      `  <rect x="140" y="${footerLineY + 26}" width="${Math.min(460, Math.max(180, hashtag.length * 16 + 48))}" height="48" rx="24" fill="${accentPill}" />`,
      `  <text x="${140 + Math.min(460, Math.max(180, hashtag.length * 16 + 48)) / 2}" y="${footerLineY + 57}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="21" fill="${accentPillText}">${escapeXml(hashtag)}</text>`
    );
  } else {
    parts.push(
      `  <text x="140" y="${footerLineY + 56}" font-family="Roboto, sans-serif" font-weight="700" font-size="21" fill="${textPrimary}">WallWishes Digital Pledge</text>`
    );
  }

  const dateText = pledge.created_at.slice(0, 10);
  parts.push(
    `  <text x="${width - 140}" y="${footerLineY + 56}" text-anchor="end" font-family="Roboto, sans-serif" font-weight="500" font-size="20" fill="${textMuted}">${escapeXml(dateText)}</text>`,
    `</svg>`
  );

  return parts.join('\n');
}
