import { generateColorScheme } from 'm3-expressive-react';
import { formatHashtag } from './engagement';
import { escapeXml, fitSignatureSvg, truncateText } from './signature-vector';
import { buildReviewSvg } from './review-svg';
import type { PledgePublic, SessionPublic, ThemeMode } from './types';

export const KEEPSAKE_WIDTH = 1920;
export const KEEPSAKE_HEIGHT = 1080;

const DEFAULT_KEEPSAKE_SEED = '#4A3B8C';
const SERIF_FONT =
  "Georgia, 'Palatino Linotype', 'Times New Roman', Roboto, serif";
const SANS_FONT =
  "'Segoe UI', Roboto, -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";

function normalizeHex(hex: string): string | null {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

function parseHexRgb(hex: string): [number, number, number] {
  const normalized = normalizeHex(hex) ?? DEFAULT_KEEPSAKE_SEED;
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const t = Math.max(0, Math.min(1, weightB));
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const toByte = (a: number, b: number) =>
    Math.round(a + (b - a) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r1, r2)}${toByte(g1, g2)}${toByte(b1, b2)}`;
}

function splitMessageLines(message: string, maxCharsPerLine = 68): [string, string] {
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

function formatKeepsakeDate(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) {
    return createdAt.slice(0, 10);
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

function buildCornerOrnament(
  x: number,
  y: number,
  dirX: 1 | -1,
  dirY: 1 | -1,
  color: string,
  opacity: number
): string {
  const arm = 28;
  const px = x + dirX * 7;
  const py = y + dirY * 7;
  return [
    `  <path d="M ${x + dirX * arm} ${y} L ${x} ${y} L ${x} ${y + dirY * arm}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="square" stroke-opacity="${opacity}" />`,
    `  <polygon points="${px},${py - 4} ${px + 4},${py} ${px},${py + 4} ${px - 4},${py}" fill="${color}" fill-opacity="${(opacity + 0.1).toFixed(2)}" />`,
  ].join('\n');
}

function buildVerificationSeal(cx: number, cy: number, color: string, isDark: boolean): string {
  const innerStrokeOpacity = isDark ? '0.55' : '0.45';
  const outerStrokeOpacity = isDark ? '0.35' : '0.28';
  const fillOpacity = isDark ? '0.16' : '0.09';
  return [
    `  <g transform="translate(${cx}, ${cy})">`,
    `    <circle cx="0" cy="0" r="24" fill="${color}" fill-opacity="${fillOpacity}" stroke="${color}" stroke-width="1.25" stroke-opacity="${outerStrokeOpacity}" stroke-dasharray="3 3" />`,
    `    <circle cx="0" cy="0" r="17" fill="none" stroke="${color}" stroke-width="1.5" stroke-opacity="${innerStrokeOpacity}" />`,
    `    <path d="M -5.5 0.5 L -1.5 4.5 L 6.5 -4.5" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.88" />`,
    `  </g>`,
  ].join('\n');
}

/**
 * Generates an editorial 1920x1080 (16:9) digital pledge keepsake certificate
 * styled from the session's brand seed color and theme mode.
 */
export function buildKeepsakeCardSvg(
  session: SessionPublic,
  pledge: PledgePublic,
  theme: ThemeMode = session.default_theme
): string {
  const width = KEEPSAKE_WIDTH;
  const height = KEEPSAKE_HEIGHT;
  const cx = width / 2;

  const safeSeed = normalizeHex(session.seed_color) ?? DEFAULT_KEEPSAKE_SEED;
  const scheme = generateColorScheme({
    seedColor: safeSeed,
    mode: theme,
    variant: 'fidelity',
  });

  const isDark = theme === 'dark';
  const primary = scheme['primary'];
  const primaryContainer = scheme['primary-container'];
  const secondary = scheme['secondary'];

  // Outer gallery matte colors
  const matteStart = isDark
    ? mixHex(primaryContainer, '#06080D', 0.65)
    : mixHex(primaryContainer, '#0B0E14', 0.28);
  const matteEnd = isDark
    ? mixHex(scheme['surface'], '#04060A', 0.78)
    : mixHex(primary, '#070A0F', 0.48);
  const matteArcColor = isDark ? primary : '#FFFFFF';
  const matteArcOpacity = isDark ? '0.09' : '0.07';

  // Certificate sheet & accent colors
  const sheetStart = isDark
    ? mixHex(scheme['surface-container'], primaryContainer, 0.12)
    : '#FFFFFF';
  const sheetMid = isDark
    ? mixHex(scheme['surface-container-low'], '#0A0D14', 0.32)
    : mixHex('#FFFDF9', scheme['surface'], 0.55);
  const sheetEnd = isDark
    ? mixHex('#090C12', primaryContainer, 0.14)
    : mixHex('#F7F3EA', scheme['surface-container-low'], 0.45);

  const outerFrameColor = isDark
    ? primary
    : mixHex(primaryContainer, '#B8893A', 0.32);
  const innerFrameColor = isDark
    ? mixHex(primary, '#F5F3EE', 0.25)
    : mixHex(scheme['outline-variant'], '#B8893A', 0.28);
  const cornerColor = isDark
    ? primary
    : mixHex(primary, '#B8893A', 0.25);

  // Typography & stage colors
  const eyebrowColor = primary;
  const titleColor = isDark ? '#F8F7F4' : mixHex(scheme['on-surface'], '#111827', 0.5);
  const mutedColor = isDark
    ? mixHex(scheme['on-surface-variant'], '#E5E7EB', 0.24)
    : scheme['on-surface-variant'];
  const accentLabelColor = isDark ? primary : primaryContainer;
  const signatureInk = isDark ? '#F5F3EE' : '#111827';

  const stageFillTop = isDark
    ? mixHex('#080B11', scheme['surface-container-lowest'], 0.5)
    : '#FFFFFF';
  const stageFillBottom = isDark
    ? mixHex('#0D1119', primaryContainer, 0.14)
    : mixHex('#FCFBF7', scheme['surface-container-low'], 0.4);
  const stageBorderColor = isDark
    ? primary
    : mixHex(scheme['outline-variant'], primaryContainer, 0.3);
  const stageBorderOpacity = isDark ? '0.24' : '0.52';

  const badgeFill = isDark
    ? mixHex('#141A24', primaryContainer, 0.32)
    : mixHex('#FFFFFF', primaryContainer, 0.09);
  const badgeStroke = isDark ? primary : primaryContainer;
  const badgeTextColor = primary;

  // Content strings
  const hashtag = formatHashtag(session.engagement_config?.keepsake_hashtag ?? '');
  const rawHeadline =
    session.engagement_config?.keepsake_headline?.trim() || (session.submission_type === 'textarea' ? 'I shared a review!' : 'I signed the pledge wall!');
  const headlineUpper = truncateText(rawHeadline, 42).toUpperCase();
  const displayTitle = truncateText(session.title.trim() || 'Pledge Wall', 58);
  const displaySubtitle = session.subtitle?.trim()
    ? truncateText(session.subtitle.trim(), 74)
    : '';

  const displayName =
    session.show_pledge_names && pledge.name?.trim()
      ? truncateText(pledge.name.trim(), 38).toUpperCase()
      : '';
  const displayOrg = pledge.organization?.trim()
    ? truncateText(pledge.organization.trim(), 56)
    : '';
  const isReview = session.submission_type === 'textarea' || pledge.review_text != null || pledge.signature_strokes.paths.length === 0;
  const rawQuote = isReview
    ? ''
    : pledge.message?.trim() || session.pledge_statement?.trim() || '';
  const [quoteLine1, quoteLine2] = rawQuote
    ? splitMessageLines(`“${rawQuote}”`, 68)
    : ['', ''];
  const isPersonalMessage = Boolean(pledge.message?.trim());
  const dateText = formatKeepsakeDate(pledge.created_at);

  // Measure attribution zone bottom-to-top before finalizing stage height
  interface TextPlacement {
    kind: 'name' | 'org' | 'quote1' | 'quote2';
    y: number;
    text: string;
  }
  const attributionItems: TextPlacement[] = [];
  let cursor = 0;
  if (displayName) {
    cursor += 28;
    attributionItems.push({ kind: 'name', y: cursor, text: displayName });
    cursor += displayOrg ? 10 : 16;
  }
  if (displayOrg) {
    cursor += 20;
    attributionItems.push({ kind: 'org', y: cursor, text: displayOrg });
    cursor += 16;
  }
  if (quoteLine1) {
    cursor += 24;
    attributionItems.push({ kind: 'quote1', y: cursor, text: quoteLine1 });
    cursor += 8;
    if (quoteLine2) {
      cursor += 30;
      attributionItems.push({ kind: 'quote2', y: cursor, text: quoteLine2 });
      cursor += 8;
    }
  }
  const attributionHeight = Math.max(0, cursor);

  // Header vertical coordinates
  const hasLogo = Boolean(session.logo_data_url);
  const sparseTopOffset = !hasLogo && !displaySubtitle ? 16 : 0;
  let headerBottomY = 0;
  const headerSvg: string[] = [];

  if (hasLogo && session.logo_data_url) {
    headerSvg.push(
      `  <rect x="${cx - 76}" y="112" width="152" height="72" rx="16" fill="#FFFFFF" stroke="${stageBorderColor}" stroke-opacity="${isDark ? '0.35' : '0.55'}" stroke-width="1.5" />`,
      `  <image href="${escapeXml(session.logo_data_url)}" x="${cx - 64}" y="120" width="128" height="56" preserveAspectRatio="xMidYMid meet" />`
    );
    headerBottomY = 184;
  } else {
    const crownY = 128 + sparseTopOffset;
    headerSvg.push(
      `  <line x1="${cx - 66}" y1="${crownY}" x2="${cx - 18}" y2="${crownY}" stroke="${outerFrameColor}" stroke-width="1.25" stroke-opacity="0.48" />`,
      `  <polygon points="${cx},${crownY - 6} ${cx + 6},${crownY} ${cx},${crownY + 6} ${cx - 6},${crownY}" fill="${eyebrowColor}" fill-opacity="0.72" />`,
      `  <line x1="${cx + 18}" y1="${crownY}" x2="${cx + 66}" y2="${crownY}" stroke="${outerFrameColor}" stroke-width="1.25" stroke-opacity="0.48" />`
    );
    headerBottomY = crownY + 8;
  }

  // Eyebrow headline flanked by crisp hairlines
  const eyebrowY = headerBottomY + 36;
  const halfEyebrowWidth = Math.min(600, Math.max(104, Math.round(headlineUpper.length * 6.6 + 18)));
  const ruleGap = 18;
  const ruleLength = 54;
  headerSvg.push(
    `  <line x1="${cx - halfEyebrowWidth - ruleGap - ruleLength}" y1="${eyebrowY - 6}" x2="${cx - halfEyebrowWidth - ruleGap}" y2="${eyebrowY - 6}" stroke="${eyebrowColor}" stroke-width="1.25" stroke-opacity="0.42" />`,
    `  <text x="${cx}" y="${eyebrowY}" text-anchor="middle" font-family="${SANS_FONT}" font-weight="700" font-size="16" letter-spacing="4.2" fill="${eyebrowColor}">${escapeXml(headlineUpper)}</text>`,
    `  <line x1="${cx + halfEyebrowWidth + ruleGap}" y1="${eyebrowY - 6}" x2="${cx + halfEyebrowWidth + ruleGap + ruleLength}" y2="${eyebrowY - 6}" stroke="${eyebrowColor}" stroke-width="1.25" stroke-opacity="0.42" />`
  );

  // Event title & optional subtitle
  const titleFontSize = hasLogo
    ? (displayTitle.length > 34 ? 40 : 48)
    : (displayTitle.length > 34 ? 44 : 54);
  const titleY = eyebrowY + (hasLogo ? 54 : 58);
  headerSvg.push(
    `  <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="${SERIF_FONT}" font-weight="700" font-size="${titleFontSize}" letter-spacing="-0.3" fill="${titleColor}">${escapeXml(displayTitle)}</text>`
  );

  let dividerY = titleY + 32;
  if (displaySubtitle) {
    const subY = titleY + (hasLogo ? 36 : 40);
    const subSize = hasLogo ? 20 : 21;
    headerSvg.push(
      `  <text x="${cx}" y="${subY}" text-anchor="middle" font-family="${SANS_FONT}" font-weight="500" font-size="${subSize}" letter-spacing="0.4" fill="${mutedColor}">${escapeXml(displaySubtitle)}</text>`
    );
    dividerY = subY + 28;
  }

  headerSvg.push(
    `  <line x1="${cx - 120}" y1="${dividerY}" x2="${cx - 16}" y2="${dividerY}" stroke="${outerFrameColor}" stroke-width="1" stroke-opacity="0.35" />`,
    `  <polygon points="${cx},${dividerY - 4.5} ${cx + 4.5},${dividerY} ${cx},${dividerY + 4.5} ${cx - 4.5},${dividerY}" fill="${eyebrowColor}" fill-opacity="0.6" />`,
    `  <line x1="${cx + 16}" y1="${dividerY}" x2="${cx + 120}" y2="${dividerY}" stroke="${outerFrameColor}" stroke-width="1" stroke-opacity="0.35" />`
  );

  // Hero signature stage geometry
  const footerLineY = 892;
  const sigX = 300;
  const sigW = 1320;
  const sigY = dividerY + 26;
  const reservedAttribution = attributionHeight > 0 ? attributionHeight + 48 : 28;
  const availableStageH = footerLineY - sigY - reservedAttribution;
  const sigH = Math.max(255, Math.min(410, availableStageH));
  const sigBottom = sigY + sigH;

  // Anchor signer attribution & quote gently closer to the signature stage
  const attrBandH = footerLineY - sigBottom;
  const attrTop =
    sigBottom + Math.min(52, Math.max(22, Math.round((attrBandH - attributionHeight) * 0.44)));

  // Build SVG document
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">`,
    `  <defs>`,
    `    <linearGradient id="keepsakeMatteGrad" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `      <stop offset="0%" stop-color="${matteStart}" />`,
    `      <stop offset="100%" stop-color="${matteEnd}" />`,
    `    </linearGradient>`,
    `    <radialGradient id="keepsakeHaloGrad" cx="50%" cy="35%" r="65%">`,
    `      <stop offset="0%" stop-color="${isDark ? primary : secondary}" stop-opacity="${isDark ? '0.16' : '0.2'}" />`,
    `      <stop offset="100%" stop-color="${matteEnd}" stop-opacity="0" />`,
    `    </radialGradient>`,
    `    <linearGradient id="keepsakeSheetGrad" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `      <stop offset="0%" stop-color="${sheetStart}" />`,
    `      <stop offset="55%" stop-color="${sheetMid}" />`,
    `      <stop offset="100%" stop-color="${sheetEnd}" />`,
    `    </linearGradient>`,
    `    <linearGradient id="keepsakeStageGrad" x1="0%" y1="0%" x2="0%" y2="100%">`,
    `      <stop offset="0%" stop-color="${stageFillTop}" />`,
    `      <stop offset="100%" stop-color="${stageFillBottom}" />`,
    `    </linearGradient>`,
    `  </defs>`,

    // Outer gallery matte + ambient radial halo + subtle concentric corner arcs
    `  <rect width="${width}" height="${height}" fill="url(#keepsakeMatteGrad)" />`,
    `  <rect width="${width}" height="${height}" fill="url(#keepsakeHaloGrad)" />`,
    `  <circle cx="0" cy="0" r="380" fill="none" stroke="${matteArcColor}" stroke-width="1.5" stroke-opacity="${matteArcOpacity}" />`,
    `  <circle cx="0" cy="0" r="500" fill="none" stroke="${matteArcColor}" stroke-width="1" stroke-opacity="${matteArcOpacity}" />`,
    `  <circle cx="${width}" cy="${height}" r="380" fill="none" stroke="${matteArcColor}" stroke-width="1.5" stroke-opacity="${matteArcOpacity}" />`,
    `  <circle cx="${width}" cy="${height}" r="500" fill="none" stroke="${matteArcColor}" stroke-width="1" stroke-opacity="${matteArcOpacity}" />`,

    // Soft layered elevation shadow under sheet
    `  <rect x="52" y="58" width="1816" height="984" rx="24" fill="#000000" fill-opacity="${isDark ? '0.45' : '0.24'}" />`,
    `  <rect x="52" y="52" width="1816" height="984" rx="24" fill="#000000" fill-opacity="${isDark ? '0.25' : '0.12'}" />`,

    // Primary certificate sheet
    `  <rect x="52" y="48" width="1816" height="984" rx="24" fill="url(#keepsakeSheetGrad)" stroke="${outerFrameColor}" stroke-width="1.5" stroke-opacity="${isDark ? '0.32' : '0.3'}" />`,

    // Double-hairline inset certificate frame + 4 corner architectural brackets
    `  <rect x="80" y="76" width="1760" height="928" rx="16" fill="none" stroke="${outerFrameColor}" stroke-width="1.5" stroke-opacity="${isDark ? '0.34' : '0.45'}" />`,
    `  <rect x="92" y="88" width="1736" height="904" rx="12" fill="none" stroke="${innerFrameColor}" stroke-width="1" stroke-opacity="${isDark ? '0.2' : '0.32'}" />`,
    buildCornerOrnament(108, 104, 1, 1, cornerColor, isDark ? 0.55 : 0.6),
    buildCornerOrnament(1812, 104, -1, 1, cornerColor, isDark ? 0.55 : 0.6),
    buildCornerOrnament(108, 976, 1, -1, cornerColor, isDark ? 0.55 : 0.6),
    buildCornerOrnament(1812, 976, -1, -1, cornerColor, isDark ? 0.55 : 0.6),

    // Header band
    ...headerSvg,

    // Hero inlaid signature stage
    `  <rect x="${sigX}" y="${sigY + 3}" width="${sigW}" height="${sigH}" rx="18" fill="#000000" fill-opacity="${isDark ? '0.22' : '0.04'}" />`,
    `  <rect x="${sigX}" y="${sigY}" width="${sigW}" height="${sigH}" rx="18" fill="url(#keepsakeStageGrad)" stroke="${stageBorderColor}" stroke-opacity="${stageBorderOpacity}" stroke-width="1.5" />`,
    `  <circle cx="${cx}" cy="${sigY + sigH / 2}" r="${Math.round(Math.min(sigH * 0.34, 110))}" fill="none" stroke="${eyebrowColor}" stroke-width="1.5" stroke-opacity="0.045" />`,
    `  <circle cx="${cx}" cy="${sigY + sigH / 2}" r="${Math.round(Math.min(sigH * 0.25, 80))}" fill="none" stroke="${eyebrowColor}" stroke-width="1" stroke-dasharray="4 6" stroke-opacity="0.045" />`,
    `  <line x1="${sigX + 80}" y1="${sigBottom - 28}" x2="${sigX + sigW - 80}" y2="${sigBottom - 28}" stroke="${signatureInk}" stroke-width="1" stroke-opacity="${isDark ? '0.16' : '0.14'}" />`,
    isReview
      ? buildReviewSvg(pledge.review_text ?? '', pledge.rating, { x: sigX + 90, y: sigY + 24, width: sigW - 180, height: sigH - 64, inkColor: signatureInk, compact: true })
      : fitSignatureSvg(pledge.signature_strokes, { x: sigX + 90, y: sigY + 24, width: sigW - 180, height: sigH - 64 }, signatureInk),
  ];

  // Centered signer attribution & quote band
  for (const item of attributionItems) {
    const y = attrTop + item.y;
    if (item.kind === 'name') {
      parts.push(
        `  <text x="${cx}" y="${y}" text-anchor="middle" font-family="${SERIF_FONT}" font-weight="700" font-size="34" letter-spacing="2.8" fill="${titleColor}">${escapeXml(item.text)}</text>`
      );
    } else if (item.kind === 'org') {
      parts.push(
        `  <text x="${cx}" y="${y}" text-anchor="middle" font-family="${SANS_FONT}" font-weight="600" font-size="19" letter-spacing="1.4" fill="${accentLabelColor}">${escapeXml(item.text)}</text>`
      );
    } else {
      parts.push(
        `  <text x="${cx}" y="${y}" text-anchor="middle" font-family="${SERIF_FONT}" font-style="italic" font-weight="400" font-size="${isPersonalMessage ? 23 : 21}" fill="${isPersonalMessage ? titleColor : mutedColor}">${escapeXml(item.text)}</text>`
      );
    }
  }

  // Ceremonial footer separator, pill/label, center seal, and formatted date
  const footerCenterY = 938;
  parts.push(
    `  <line x1="152" y1="${footerLineY}" x2="${width - 152}" y2="${footerLineY}" stroke="${innerFrameColor}" stroke-width="1" stroke-opacity="${isDark ? '0.26' : '0.45'}" />`
  );

  if (hashtag) {
    const pillWidth = Math.min(460, Math.max(170, Math.round(hashtag.length * 13 + 48)));
    parts.push(
      `  <rect x="152" y="${footerCenterY - 21}" width="${pillWidth}" height="42" rx="21" fill="${badgeFill}" stroke="${badgeStroke}" stroke-width="1.25" stroke-opacity="0.4" />`,
      `  <text x="${152 + pillWidth / 2}" y="${footerCenterY + 6}" text-anchor="middle" font-family="${SANS_FONT}" font-weight="700" font-size="18" letter-spacing="0.4" fill="${badgeTextColor}">${escapeXml(hashtag)}</text>`
    );
  } else {
    parts.push(
      `  <text x="152" y="${footerCenterY + 5}" font-family="${SANS_FONT}" font-weight="700" font-size="15" letter-spacing="2.6" fill="${mutedColor}">${isReview ? 'OFFICIAL DIGITAL REVIEW' : 'OFFICIAL DIGITAL PLEDGE'}</text>`
    );
  }

  parts.push(
    buildVerificationSeal(cx, footerCenterY, eyebrowColor, isDark),
    `  <text x="${width - 152}" y="${footerCenterY + 6}" text-anchor="end" font-family="${SANS_FONT}" font-weight="500" font-size="19" letter-spacing="0.4" fill="${mutedColor}">${escapeXml(dateText)}</text>`,
    `</svg>`
  );

  return parts.join('\n');
}
