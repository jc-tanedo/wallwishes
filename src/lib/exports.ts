import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { canFloat, classicSurface, foreground, wallInk } from './branding';
import { generateColorScheme } from 'm3-expressive-react';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { buildStandaloneSignatureSvg } from './signature';
import { escapeXml, fitSignatureSvg, truncateText } from './signature-vector';
import { buildReviewSvg } from './review-svg';
import { countSessionPledges, isVisiblePledge, type PledgeRecord, type SessionAdmin, type SessionPublic, type ThemeMode } from './types';
import { computeCollagePlacements } from './engagement';
import { getWallStyle, getWallStyleCardPresentation } from './wall-styles';
import { computeWallGridGeometry } from './wall-layout';

function resolveFontFiles(svg: string): string[] {
  const candidates = [
    path.join(process.cwd(), 'assets', 'fonts', 'Roboto-Regular.ttf'),
    path.join(process.cwd(), 'assets', 'fonts', 'Roboto-Medium.ttf'),
    path.join(process.cwd(), 'assets', 'fonts', 'Roboto-Bold.ttf'),
  ];
  // Resvg loads fonts for every image. Only parse large fallback fonts when needed.
  if (/\p{Script=Han}|\p{Script=Hangul}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Bopomofo}|[\u3000-\u303f\uff01-\uffef]/u.test(svg)) {
    candidates.push(path.join(process.cwd(), 'assets', 'fonts', 'NotoSansCJKsc-Regular.otf'));
  }
  if (/\p{Script=Arabic}/u.test(svg)) {
    candidates.push(path.join(process.cwd(), 'assets', 'fonts', 'NotoSansArabic.ttf'));
  }
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(svg)) {
    candidates.push(path.join(process.cwd(), 'assets', 'fonts', 'NotoEmoji.ttf'));
  }
  return candidates.filter((p) => fs.existsSync(/*turbopackIgnore: true*/ p));
}

export function renderSvgToPng(svg: string, width: number): Buffer {
  const fontFiles = resolveFontFiles(svg);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: 'Roboto',
      sansSerifFamily: 'Roboto',
    },
    shapeRendering: 2,
    textRendering: 1,
    imageRendering: 0,
  });
  return Buffer.from(resvg.render().asPng());
}

const SAFE_SIGNED_NUMBER_OR_PHONE_REGEX = /^[+-]\d[\d ().\-]*$/;
const DANGEROUS_CSV_PREFIX_REGEX = /^[\t\r]|^\s*[=+\-@]/;

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe =
    DANGEROUS_CSV_PREFIX_REGEX.test(str) && !SAFE_SIGNED_NUMBER_OR_PHONE_REGEX.test(str)
      ? `'${str}`
      : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function safeSlug(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'pledger';
}

function isReviewExport(session: SessionPublic | SessionAdmin | undefined, pledges: PledgeRecord[]): boolean {
  return session?.submission_type === undefined
    ? pledges.some(pledge => Boolean(pledge.review_text))
    : session.submission_type === 'textarea';
}

export function buildSignatureFilenameBase(pledge: PledgeRecord, index: number): string {
  const num = String(index + 1).padStart(3, '0');
  const shortId = pledge.id.slice(0, 6);
  return `${num}_${safeSlug(pledge.name)}_${shortId}`;
}

export function formatPledgeStatus(
  pledge: Pick<PledgeRecord, 'is_hidden' | 'moderation_status'>
): string {
  if (pledge.moderation_status === 'pending') return 'Pending';
  if (pledge.moderation_status === 'rejected') return 'Rejected';
  return pledge.is_hidden ? 'Hidden' : 'Visible';
}

export function generateCsv(pledges: PledgeRecord[], session?: SessionPublic | SessionAdmin): Buffer {
  const hasReviews = isReviewExport(session, pledges);
  const headers = [
    'Index',
    'ID',
    'Name',
    'Organization',
    'Email',
    'Phone',
    'Message',
    'Status',
    'Submitted At',
    ...(hasReviews ? ['Review SVG File', 'Review', 'Rating'] : ['Signature SVG File', 'Signature SVG']),
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  pledges.forEach((p, idx) => {
    const fileBase = buildSignatureFilenameBase(p, idx);
    lines.push(
      [
        idx + 1,
        p.id,
        p.name,
        p.organization ?? '',
        p.email ?? '',
        p.phone ?? '',
        p.message ?? '',
        formatPledgeStatus(p),
        p.created_at,
        ...(hasReviews
          ? [`reviews/svg/${fileBase}.svg`, p.review_text ?? '', p.rating ?? '']
          : [`signatures/svg/${fileBase}.svg`, buildStandaloneSignatureSvg(p.signature_strokes)]),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  // Prepend UTF-8 BOM so Excel opens international characters properly
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

export async function generateExcel(
  session: SessionPublic | SessionAdmin,
  pledges: PledgeRecord[],
  options: { embedSignatures: boolean }
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'WallWishes';
  workbook.created = new Date();

  const hasReviews = isReviewExport(session, pledges);
  const label = hasReviews ? 'Reviews' : 'Pledges';
  const sheet = workbook.addWorksheet(label, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const columns: Partial<ExcelJS.Column>[] = [
    { header: '#', key: 'index', width: 6 },
    { header: 'Name', key: 'name', width: 24 },
    { header: 'Organization / Role', key: 'organization', width: 24 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'Message', key: 'message', width: 38 },
    ...(hasReviews ? [
      { header: 'Review', key: 'review_text', width: 48 },
      { header: 'Rating', key: 'rating', width: 10 },
    ] : []),
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Submitted At', key: 'created_at', width: 24 },
  ];

  if (options.embedSignatures) {
    columns.push({ header: hasReviews ? 'Review Card' : 'Signature', key: 'signature', width: 32 });
  }

  sheet.columns = columns;

  const seedArgb = 'FF' + session.seed_color.replace('#', '').toUpperCase();
  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: seedArgb },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (let idx = 0; idx < pledges.length; idx++) {
    const p = pledges[idx];
    const row = sheet.addRow({
      index: idx + 1,
      name: p.name,
      organization: p.organization ?? '',
      email: p.email ?? '',
      phone: p.phone ?? '',
      message: p.message ?? '',
      ...(hasReviews ? { review_text: p.review_text ?? '', rating: p.rating ?? '' } : {}),
      status: formatPledgeStatus(p),
      created_at: new Date(p.created_at).toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    });

    row.alignment = { vertical: 'middle', wrapText: true };

    if (options.embedSignatures) {
      row.height = 66;
      const svgStandalone = hasReviews
        ? buildReviewSvg(p.review_text ?? '', p.rating, { width: 800, height: 320 })
        : buildStandaloneSignatureSvg(p.signature_strokes);
      const pngBuffer = renderSvgToPng(svgStandalone, 340);
      const imageId = workbook.addImage({
        buffer: pngBuffer as unknown as ExcelJS.Buffer,
        extension: 'png',
      });
      // `row` in addImage anchor is 0-based (header is 0, first data row is 1)
      sheet.addImage(imageId, {
        tl: { col: columns.findIndex((column) => column.key === 'signature') + 0.08, row: idx + 1 + 0.08 },
        ext: { width: 185, height: 56 },
        editAs: 'oneCell',
      });
    } else {
      row.height = 22;
    }
  }

  const infoSheet = workbook.addWorksheet('Session Info');
  infoSheet.columns = [
    { header: 'Property', key: 'prop', width: 26 },
    { header: 'Value', key: 'val', width: 64 },
  ];
  const infoHeader = infoSheet.getRow(1);
  infoHeader.font = { bold: true };

  const counts = countSessionPledges(pledges);
  infoSheet.addRows([
    { prop: 'Session ID', val: session.id },
    { prop: 'Event Title', val: session.title },
    { prop: 'Subtitle', val: session.subtitle },
    { prop: hasReviews ? 'Review Prompt' : 'Pledge Statement', val: session.pledge_statement },
    { prop: 'Theme Seed Color', val: session.seed_color },
    { prop: 'Default Theme', val: session.default_theme },
    { prop: `Total ${label}`, val: counts.total },
    { prop: `Visible ${label}`, val: counts.visible },
    { prop: `Pending ${label}`, val: counts.pending },
    { prop: `Hidden ${label}`, val: counts.hidden },
    { prop: 'Exported At', val: new Date().toISOString() },
  ]);

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function generateZipBundle(
  session: SessionPublic | SessionAdmin,
  pledges: PledgeRecord[]
): Promise<Buffer> {
  const zip = new JSZip();
  const hasReviews = isReviewExport(session, pledges);
  const folder = hasReviews ? 'reviews' : 'signatures';
  zip.file(hasReviews ? 'reviews.csv' : 'pledges.csv', generateCsv(pledges, session));
  zip.file(
    hasReviews ? 'reviews-with-art.xlsx' : 'pledges-with-signatures.xlsx',
    await generateExcel(session, pledges, { embedSignatures: true })
  );

  zip.file(
    'session-info.json',
    JSON.stringify(
      {
        session: {
          id: session.id,
          title: session.title,
          subtitle: session.subtitle,
          pledge_statement: session.pledge_statement,
          seed_color: session.seed_color,
          default_theme: session.default_theme,
          created_at: session.created_at,
        },
        counts: countSessionPledges(pledges),
        exported_at: new Date().toISOString(),
        pledges: pledges.map((p, idx) => {
          const base = buildSignatureFilenameBase(p, idx);
          return {
            index: idx + 1,
            id: p.id,
            name: p.name,
            organization: p.organization,
            email: p.email,
            phone: p.phone,
            message: p.message,
            ...(hasReviews ? { review_text: p.review_text, rating: p.rating ?? null } : {}),
            is_hidden: p.is_hidden,
            moderation_status: p.moderation_status,
            created_at: p.created_at,
            svg_file: `${folder}/svg/${base}.svg`,
            png_file: `${folder}/png/${base}.png`,
          };
        }),
      },
      null,
      2
    )
  );

  const svgFolder = zip.folder(`${folder}/svg`);
  const pngFolder = zip.folder(`${folder}/png`);

  for (let idx = 0; idx < pledges.length; idx++) {
    const p = pledges[idx];
    const base = buildSignatureFilenameBase(p, idx);
    const svg = hasReviews
      ? buildReviewSvg(p.review_text ?? '', p.rating)
      : buildStandaloneSignatureSvg(p.signature_strokes);
    svgFolder?.file(`${base}.svg`, svg);
    pngFolder?.file(`${base}.png`, renderSvgToPng(svg, 640));
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export function generateWallPosterSvg(
  session: SessionPublic | SessionAdmin,
  visiblePledges: PledgeRecord[],
  theme: ThemeMode,
  options?: { fixedRows?: number; fixedCols?: number }
): string {
  const scheme = generateColorScheme({
    seedColor: session.seed_color,
    mode: theme,
    variant: 'expressive',
  });

  const width = 1920;
  const showHeader = session.show_showcase_header;
  const headerHeight = showHeader ? 164 : 0;
  visiblePledges = visiblePledges.filter(isVisiblePledge);
  const { cols, rows, perPage, totalPages } = computeWallGridGeometry(visiblePledges.length, session, options);
  const collage = session.engagement_config.wall_layout === 'collage';
  const colors = session.engagement_config;
  const styleSpec = getWallStyle(colors.wall_style, colors);
  const floating = session.floating_signatures && canFloat(colors);
  const surface = classicSurface(colors, floating);
  const totalRows = collage ? rows * totalPages : Math.max(rows, Math.ceil(visiblePledges.length / cols));
  const padX = 56;
  const padY = 44;
  const gapX = 28;
  const gapY = 26;
  const cellWidth = (width - padX * 2 - gapX * (cols - 1)) / cols;
  const cellHeight = 250;
  const footerHeight = 48;
  const height = headerHeight + padY * 2 + totalRows * cellHeight + Math.max(0, totalRows - 1) * gapY + footerHeight;

  const bgSurface = colors.board_color ?? (theme === 'dark' ? scheme['surface'] : scheme['surface-container-lowest']);
  const cardBg = surface ?? (theme === 'dark' ? scheme['surface-container'] : scheme['surface-container-low']);
  const headerBg = theme === 'dark' ? scheme['primary-container'] : scheme['primary'];
  const headerBgEnd = theme === 'dark' ? scheme['secondary-container'] : scheme['secondary'];
  const headerText = theme === 'dark' ? scheme['on-primary-container'] : scheme['on-primary'];
  const inkColor = wallInk(colors, !styleSpec && floating) ?? scheme['on-surface'];
  const nameColor = inkColor;
  const subTextColor = wallInk(colors, !styleSpec && floating) ?? scheme['on-surface-variant'];
  const boardText = colors.board_color ? foreground(colors.board_color) : undefined;
  const footerColor = boardText ?? styleSpec?.footerColor ?? scheme['on-surface-variant'];
  const emptyTextColor = boardText ?? styleSpec?.boardSubTextColor ?? scheme['on-surface-variant'];
  const borderColor = colors.accent_color ?? scheme['outline-variant'];
  const accentColor = theme === 'dark' ? scheme['primary'] : scheme['primary-container'];
  const accentText = theme === 'dark' ? scheme['on-primary'] : scheme['on-primary-container'];

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
  ];

  if (showHeader || session.showcase_background) {
    parts.push(`  <defs>`);
    if (showHeader) {
      parts.push(
        `    <linearGradient id="headerGrad" x1="0%" y1="0%" x2="100%" y2="0%">`,
        `      <stop offset="0%" stop-color="${headerBg}" />`,
        `      <stop offset="100%" stop-color="${headerBgEnd}" />`,
        `    </linearGradient>`
      );
    }
    if (session.showcase_background) {
      parts.push(
        `    <clipPath id="posterBgClip">`,
        `      <rect x="0" y="0" width="${width}" height="${height}" />`,
        `    </clipPath>`
      );
    }
    parts.push(`  </defs>`);
  }

  parts.push(`  <rect width="${width}" height="${height}" fill="${bgSurface}" />`);
  if (styleSpec) parts.push(styleSpec.boardSvg(height - headerHeight, headerHeight));

  if (session.showcase_background) {
    const bg = session.showcase_background;
    const cx = width / 2;
    const cy = height / 2;
    const preserveAspectRatio = bg.fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice';
    const tx = cx + (bg.x / 100) * width;
    const ty = cy + (bg.y / 100) * height;
    parts.push(
      `  <g clip-path="url(#posterBgClip)" opacity="${(bg.opacity / 100).toFixed(3)}">`,
      `    <image href="${escapeXml(bg.image_data_url)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="${preserveAspectRatio}" transform="translate(${tx.toFixed(2)}, ${ty.toFixed(2)}) rotate(${bg.rotation}) scale(${(bg.scale / 100).toFixed(4)}) translate(${(-cx).toFixed(2)}, ${(-cy).toFixed(2)})" />`,
      `  </g>`
    );
  }

  if (showHeader) {
    parts.push(
      `  <rect x="0" y="0" width="${width}" height="${headerHeight}" fill="url(#headerGrad)" />`,
      `  <rect x="0" y="${headerHeight - 4}" width="${width}" height="4" fill="${colors.accent_color ?? scheme['tertiary']}" />`
    );

    let titleX = 64;
    if (session.logo_data_url) {
      parts.push(
        `  <rect x="64" y="34" width="96" height="96" rx="20" fill="${bgSurface}" fill-opacity="0.96" />`,
        `  <image href="${escapeXml(session.logo_data_url)}" x="74" y="44" width="76" height="76" preserveAspectRatio="xMidYMid meet" />`
      );
      titleX = 184;
    }

    parts.push(
      `  <text x="${titleX}" y="72" font-family="Roboto, sans-serif" font-weight="700" font-size="38" fill="${headerText}">${escapeXml(truncateText(session.title, 54))}</text>`
    );

    const subLine = session.subtitle
      ? `${session.subtitle}${session.pledge_statement ? '  •  ' + session.pledge_statement : ''}`
      : session.pledge_statement;

    if (subLine) {
      parts.push(
        `  <text x="${titleX}" y="114" font-family="Roboto, sans-serif" font-weight="400" font-size="21" fill="${headerText}" fill-opacity="0.88">${escapeXml(truncateText(subLine, 108))}</text>`
      );
    }

    const submissionLabel = session.submission_type === 'textarea' ? 'Review' : 'Pledge';
    const badgeText = `${visiblePledges.length} ${visiblePledges.length === 1 ? submissionLabel : `${submissionLabel}s`}`;
    parts.push(
      `  <rect x="${width - 252}" y="54" width="188" height="56" rx="28" fill="${accentColor}" />`,
      `  <text x="${width - 158}" y="90" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="22" fill="${accentText}">${escapeXml(badgeText)}</text>`
    );
  }

  if (visiblePledges.length === 0) {
    const emptyY = headerHeight + Math.round((height - headerHeight - footerHeight) / 2);
    parts.push(
      `  <text x="${width / 2}" y="${emptyY}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="500" font-size="28" fill="${emptyTextColor}">No visible ${session.submission_type === 'textarea' ? 'reviews' : 'pledges'} recorded in this session yet.</text>`
    );
  } else {
    const cells = visiblePledges.map((pledge, index) => ({ pledge, index, placement: undefined as ReturnType<typeof computeCollagePlacements>[number] | undefined }));
    if (collage) {
      for (let start = 0; start < cells.length; start += perPage) {
        const page = cells.slice(start, start + perPage);
        const boardAspect = (width - 2 * padX) / (rows * cellHeight + (rows - 1) * gapY);
        const placements = computeCollagePlacements(page.map(({ pledge }) => pledge.id), cols, rows, boardAspect);
        page.forEach((cell, index) => { cell.placement = placements[index]; });
      }
      cells.sort((left, right) => (left.placement?.zIndex ?? 0) - (right.placement?.zIndex ?? 0));
    }
    cells.forEach(({ pledge, index: idx, placement }) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cellX = padX + col * (cellWidth + gapX);
      const cellY = headerHeight + padY + row * (cellHeight + gapY);

      if (placement) {
        const boardWidth = width - 2 * padX;
        const boardHeight = rows * cellHeight + (rows - 1) * gapY;
        const centerX = padX + boardWidth * placement.leftPercent / 100;
        const centerY = headerHeight + padY + Math.floor(idx / perPage) * (boardHeight + gapY)
          + boardHeight * placement.topPercent / 100;
        const scaleX = boardWidth * placement.widthPercent / 100 / cellWidth * placement.scale;
        const scaleY = boardHeight * placement.heightPercent / 100 / cellHeight * placement.scale;
        parts.push(`  <g transform="translate(${centerX} ${centerY}) rotate(${placement.rotationDeg}) scale(${scaleX} ${scaleY}) translate(${-cellX - cellWidth / 2} ${-cellY - cellHeight / 2})">`);
      }

      const displayName = session.show_pledge_names && pledge.name ? pledge.name.toUpperCase() : '';
      const displayOrg = pledge.organization ?? '';
      const hasLabel = Boolean(displayName || displayOrg);
      const cardStyle = styleSpec
        ? getWallStyleCardPresentation(styleSpec, pledge.id, false)
        : null;

      let sigBoxX = cellX + 12;
      let sigBoxY = cellY + 12;
      let sigBoxW = cellWidth - 24;
      let sigBoxH = hasLabel ? (displayName && displayOrg ? 168 : 192) : cellHeight - 24;
      let sigInk = cardStyle?.inkColor ?? inkColor;

      if (styleSpec) {
        const cardWidth = Math.min(cellWidth, styleSpec.poster.maxCardWidth);
        const cardX = cellX + (cellWidth - cardWidth) / 2;
        parts.push(
          `<g transform="rotate(${placement ? 0 : cardStyle!.tilt} ${cellX + cellWidth / 2} ${cellY + cellHeight / 2})">`,
          `<g transform="translate(${cardX} ${cellY})">${styleSpec.cardSvg(pledge.id, idx, cardWidth, cellHeight)}</g>`
        );
        sigBoxX = cardX + styleSpec.poster.insetX;
        sigBoxY = cellY + styleSpec.poster.top;
        sigBoxW = cardWidth - styleSpec.poster.insetX * 2;
        sigBoxH = hasLabel ? styleSpec.poster.sigHeightWithLabel : styleSpec.poster.sigHeightNoLabel;

      } else if (!floating) {
        const insetH = hasLabel ? 156 : cellHeight - 28;
        parts.push(
          `  <rect x="${cellX.toFixed(1)}" y="${cellY.toFixed(1)}" width="${cellWidth.toFixed(1)}" height="${cellHeight}" rx="20" fill="${cardBg}" stroke="${borderColor}" stroke-width="1.5" />`,
          `  <rect x="${(cellX + 16).toFixed(1)}" y="${(cellY + 14).toFixed(1)}" width="${(cellWidth - 32).toFixed(1)}" height="${insetH}" rx="14" fill="${surface ?? '#FFFFFF'}" stroke="${borderColor}" stroke-opacity="0.35" stroke-width="1" />`
        );
        sigBoxX = cellX + 24;
        sigBoxY = cellY + 20;
        sigBoxW = cellWidth - 48;
        sigBoxH = insetH - 12;
        sigInk = wallInk(colors) ?? '#111827';
      }

      parts.push(session.submission_type === 'textarea'
        ? buildReviewSvg(pledge.review_text ?? '', pledge.rating, { x: sigBoxX, y: sigBoxY, width: sigBoxW, height: sigBoxH, inkColor: sigInk, accentColor: colors.accent_color, compact: true })
        : fitSignatureSvg(pledge.signature_strokes, { x: sigBoxX, y: sigBoxY, width: sigBoxW, height: sigBoxH }, sigInk));

      if (!styleSpec && !floating && hasLabel) {
        const lineY = cellY + 184;
        parts.push(
          `  <line x1="${(cellX + 36).toFixed(1)}" y1="${lineY}" x2="${(cellX + cellWidth - 36).toFixed(1)}" y2="${lineY}" stroke="${borderColor}" stroke-width="1" stroke-opacity="0.6" />`
        );
      }

      const centerX = cellX + cellWidth / 2;
      if (styleSpec) parts.push(`<g transform="translate(0 ${styleSpec.poster.labelOffsetY})">`);
      const nameLimit = styleSpec ? Math.floor(sigBoxW / 12) : 28;
      const orgLimit = styleSpec ? Math.floor(sigBoxW / 9) : 34;
      if (displayName && displayOrg) {
        parts.push(
          `  <text x="${centerX.toFixed(1)}" y="${cellY + 212}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="16" letter-spacing="0.6" fill="${cardStyle?.nameColor ?? nameColor}">${escapeXml(truncateText(displayName, nameLimit))}</text>`,
          `  <text x="${centerX.toFixed(1)}" y="${cellY + 234}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="400" font-size="13.5" fill="${cardStyle?.subTextColor ?? subTextColor}">${escapeXml(truncateText(displayOrg, orgLimit))}</text>`
        );
      } else if (displayName) {
        parts.push(
          `  <text x="${centerX.toFixed(1)}" y="${cellY + 220}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="16" letter-spacing="0.6" fill="${cardStyle?.nameColor ?? nameColor}">${escapeXml(truncateText(displayName, nameLimit))}</text>`
        );
      } else if (displayOrg) {
        parts.push(
          `  <text x="${centerX.toFixed(1)}" y="${cellY + 220}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="500" font-size="14" fill="${cardStyle?.subTextColor ?? subTextColor}">${escapeXml(truncateText(displayOrg, orgLimit))}</text>`
        );
      }
      if (styleSpec) parts.push('</g></g>');
      if (placement) parts.push('  </g>');
    });
  }

  parts.push(
    `  <text x="64" y="${height - (styleSpec ? styleSpec.poster.footerBottomOffset : 18)}" font-family="Roboto, sans-serif" font-weight="400" font-size="14" fill="${footerColor}">Session ID: ${escapeXml(session.id)}  •  Generated ${escapeXml(new Date().toISOString().slice(0, 10))}</text>`,
    `</svg>`
  );

  return parts.join('\n');
}

export function generateWallPosterPng(
  session: SessionPublic | SessionAdmin,
  visiblePledges: PledgeRecord[],
  theme: ThemeMode
): Buffer {
  const svg = generateWallPosterSvg(session, visiblePledges, theme);
  return renderSvgToPng(svg, 3840);
}

export async function generateWallPosterPdf(
  session: SessionPublic | SessionAdmin,
  visiblePledges: PledgeRecord[],
  theme: ThemeMode
): Promise<Buffer> {
  visiblePledges = visiblePledges.filter(isVisiblePledge);
  const { rows, cols, perPage } = computeWallGridGeometry(visiblePledges.length, session);

  const chunks: PledgeRecord[][] = [];
  if (visiblePledges.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < visiblePledges.length; i += perPage) {
      chunks.push(visiblePledges.slice(i, i + perPage));
    }
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${session.title} — ${session.submission_type === 'textarea' ? 'Review Wall' : 'Pledge Wall'}`);
  pdfDoc.setCreator('WallWishes');

  for (const chunk of chunks) {
    const pageSvg = generateWallPosterSvg(session, chunk, theme, { fixedRows: rows, fixedCols: cols });
    const pngBuffer = renderSvgToPng(pageSvg, 2400);
    const pngImage = await pdfDoc.embedPng(pngBuffer);
    const { width, height } = pngImage.size();
    const page = pdfDoc.addPage([width * 0.5, height * 0.5]);
    page.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: width * 0.5,
      height: height * 0.5,
    });
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

type ExportInput = {
  session: SessionPublic | SessionAdmin;
  pledges: PledgeRecord[];
  theme: ThemeMode;
};

const exportFormats = {
  csv: {
    contentType: 'text/csv; charset=utf-8',
    suffix: () => 'pledges.csv',
    render: ({ session, pledges }: ExportInput) => generateCsv(pledges, session),
  },
  xlsx: {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    suffix: () => 'pledges.xlsx',
    render: ({ session, pledges }: ExportInput) => generateExcel(session, pledges, { embedSignatures: false }),
  },
  'xlsx-images': {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    suffix: () => 'pledges-with-signatures.xlsx',
    render: ({ session, pledges }: ExportInput) => generateExcel(session, pledges, { embedSignatures: true }),
  },
  zip: {
    contentType: 'application/zip',
    suffix: () => 'bundle.zip',
    render: ({ session, pledges }: ExportInput) => generateZipBundle(session, pledges),
  },
  'poster-svg': {
    contentType: 'image/svg+xml; charset=utf-8',
    suffix: (theme: ThemeMode) => `wall-${theme}.svg`,
    render: ({ session, pledges, theme }: ExportInput) => Buffer.from(generateWallPosterSvg(session, pledges, theme)),
  },
  'poster-png': {
    contentType: 'image/png',
    suffix: (theme: ThemeMode) => `wall-${theme}.png`,
    render: ({ session, pledges, theme }: ExportInput) => generateWallPosterPng(session, pledges, theme),
  },
  'poster-pdf': {
    contentType: 'application/pdf',
    suffix: (theme: ThemeMode) => `wall-${theme}.pdf`,
    render: ({ session, pledges, theme }: ExportInput) => generateWallPosterPdf(session, pledges, theme),
  },
} as const;

export async function generateSessionAccessCardSvg(
  session: SessionPublic | SessionAdmin,
  adminToken: string,
  origin: string
): Promise<string> {
  const cleanBase = origin.replace(/\/+$/, '');
  const pledgeUrl = `${cleanBase}/s/${session.id}/pledge`;
  const showcaseUrl = `${cleanBase}/s/${session.id}/showcase`;
  const adminUrl = `${cleanBase}/s/${session.id}/admin?token=${encodeURIComponent(adminToken)}`;

  const [qrPledge, qrShowcase, qrAdmin] = await Promise.all([
    QRCode.toDataURL(pledgeUrl, { width: 320, margin: 2 }),
    QRCode.toDataURL(showcaseUrl, { width: 320, margin: 2 }),
    QRCode.toDataURL(adminUrl, { width: 320, margin: 2 }),
  ]);

  const width = 1320;
  const height = 760;
  const headerColor = session.seed_color || '#4A3B8C';

  const cards = [
    { label: 'Pledge Kiosk', sub: 'For guests & tablet stands', qr: qrPledge, isPrivate: false },
    { label: 'Big Screen Showcase', sub: 'For LED wall / projector', qr: qrShowcase, isPrivate: false },
    { label: 'Organizer Admin', sub: 'Exports, moderation & settings', qr: qrAdmin, isPrivate: true },
  ];

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <rect width="${width}" height="${height}" fill="#F8F7FC" />`,
    `  <rect x="0" y="0" width="${width}" height="150" fill="${escapeXml(headerColor)}" />`,
    `  <text x="52" y="72" font-family="Roboto, sans-serif" font-weight="700" font-size="38" fill="#FFFFFF">${escapeXml(truncateText(session.title, 48))}</text>`,
    `  <text x="52" y="114" font-family="Roboto, sans-serif" font-weight="500" font-size="22" fill="#FFFFFF" fill-opacity="0.88">Session ID: ${escapeXml(session.id)}   •   Save this card to resume anytime</text>`,
  ];

  cards.forEach((card, idx) => {
    const x = 52 + idx * 412;
    const y = 196;
    const w = 392;
    const h = 490;
    const noteColor = card.isPrivate ? '#9B2C4A' : '#1B6B50';
    const noteText = card.isPrivate
      ? 'KEEP PRIVATE — CONTAINS ADMIN KEY'
      : 'SHAREABLE WITH EVENT GUESTS';

    parts.push(
      `  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="24" fill="#FFFFFF" stroke="#D9D5E6" stroke-width="2" />`,
      `  <text x="${x + 28}" y="${y + 48}" font-family="Roboto, sans-serif" font-weight="700" font-size="24" fill="#1D1B20">${escapeXml(card.label)}</text>`,
      `  <text x="${x + 28}" y="${y + 76}" font-family="Roboto, sans-serif" font-weight="400" font-size="16" fill="#5F5B6B">${escapeXml(card.sub)}</text>`,
      `  <image href="${escapeXml(card.qr)}" x="${x + 46}" y="${y + 104}" width="300" height="300" />`,
      `  <text x="${x + 28}" y="${y + 448}" font-family="Roboto, sans-serif" font-weight="700" font-size="15" fill="${noteColor}">${noteText}</text>`
    );
  });

  parts.push(
    `  <text x="52" y="728" font-family="Roboto, sans-serif" font-weight="400" font-size="15" fill="#5F5B6B">Admin URL: ${escapeXml(truncateText(adminUrl, 140))}</text>`,
    `</svg>`
  );

  return parts.join('\n');
}

export async function generateSessionAccessCardPng(
  session: SessionPublic | SessionAdmin,
  adminToken: string,
  origin: string
): Promise<Buffer> {
  const svg = await generateSessionAccessCardSvg(session, adminToken, origin);
  return renderSvgToPng(svg, 1320);
}

export async function buildSessionExport(
  session: ExportInput['session'], pledges: PledgeRecord[], format: string, theme: ThemeMode
) {
  if (!Object.hasOwn(exportFormats, format)) return null;
  const { contentType, suffix, render } = exportFormats[format as keyof typeof exportFormats];
  const slug = session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const exportSuffix = session.submission_type === 'textarea'
    ? suffix(theme).replace('pledges-with-signatures', 'reviews-with-art').replace('pledges', 'reviews')
    : suffix(theme);
  return {
    contentType,
    filename: `${slug || 'wallwishes'}-${session.id}-${exportSuffix}`,
    data: await render({ session, pledges, theme }),
  };
}
