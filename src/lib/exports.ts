import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { generateColorScheme } from 'm3-expressive-react';
import { PDFDocument } from 'pdf-lib';
import { buildStandaloneSignatureSvg, parseViewBox } from './signature';
import type { PledgeRecord, SessionPublic, ThemeMode } from './types';

function resolveFontFiles(): string[] {
  const candidates = [
    path.join(process.cwd(), 'assets', 'fonts', 'Roboto-Regular.ttf'),
    path.join(process.cwd(), 'assets', 'fonts', 'Roboto-Medium.ttf'),
    path.join(process.cwd(), 'assets', 'fonts', 'Roboto-Bold.ttf'),
  ];
  return candidates.filter((p) => fs.existsSync(/*turbopackIgnore: true*/ p));
}

export function renderSvgToPng(svg: string, width: number): Buffer {
  const fontFiles = resolveFontFiles();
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

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function safeSlug(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'pledger';
}

export function buildSignatureFilenameBase(pledge: PledgeRecord, index: number): string {
  const num = String(index + 1).padStart(3, '0');
  const shortId = pledge.id.slice(0, 6);
  return `${num}_${safeSlug(pledge.name)}_${shortId}`;
}

export function generateCsv(pledges: PledgeRecord[]): Buffer {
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
    'Signature SVG File',
    'Signature SVG',
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  pledges.forEach((p, idx) => {
    const fileBase = buildSignatureFilenameBase(p, idx);
    const svgStandalone = buildStandaloneSignatureSvg(p.signature_strokes);
    lines.push(
      [
        idx + 1,
        p.id,
        p.name,
        p.organization ?? '',
        p.email ?? '',
        p.phone ?? '',
        p.message ?? '',
        p.is_hidden ? 'Hidden' : 'Visible',
        p.created_at,
        `signatures/svg/${fileBase}.svg`,
        svgStandalone,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  // Prepend UTF-8 BOM so Excel opens international characters properly
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

export async function generateExcel(
  session: SessionPublic,
  pledges: PledgeRecord[],
  options: { embedSignatures: boolean }
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'WallWishes';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Pledges', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const columns: Partial<ExcelJS.Column>[] = [
    { header: '#', key: 'index', width: 6 },
    { header: 'Name', key: 'name', width: 24 },
    { header: 'Organization / Role', key: 'organization', width: 24 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'Message', key: 'message', width: 38 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Submitted At', key: 'created_at', width: 24 },
  ];

  if (options.embedSignatures) {
    columns.push({ header: 'Signature', key: 'signature', width: 32 });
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
      status: p.is_hidden ? 'Hidden' : 'Visible',
      created_at: new Date(p.created_at).toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    });

    row.alignment = { vertical: 'middle', wrapText: true };

    if (options.embedSignatures) {
      row.height = 66;
      const svgStandalone = buildStandaloneSignatureSvg(p.signature_strokes);
      const pngBuffer = renderSvgToPng(svgStandalone, 340);
      const imageId = workbook.addImage({
        buffer: pngBuffer as unknown as ExcelJS.Buffer,
        extension: 'png',
      });
      // `row` in addImage anchor is 0-based (header is 0, first data row is 1)
      sheet.addImage(imageId, {
        tl: { col: 8.08, row: idx + 1 + 0.08 },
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

  const visibleCount = pledges.filter((p) => !p.is_hidden).length;
  infoSheet.addRows([
    { prop: 'Session ID', val: session.id },
    { prop: 'Event Title', val: session.title },
    { prop: 'Subtitle', val: session.subtitle },
    { prop: 'Pledge Statement', val: session.pledge_statement },
    { prop: 'Theme Seed Color', val: session.seed_color },
    { prop: 'Default Theme', val: session.default_theme },
    { prop: 'Total Pledges', val: pledges.length },
    { prop: 'Visible Pledges', val: visibleCount },
    { prop: 'Hidden Pledges', val: pledges.length - visibleCount },
    { prop: 'Exported At', val: new Date().toISOString() },
  ]);

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function generateZipBundle(
  session: SessionPublic,
  pledges: PledgeRecord[]
): Promise<Buffer> {
  const zip = new JSZip();

  zip.file('pledges.csv', generateCsv(pledges));
  zip.file(
    'pledges-with-signatures.xlsx',
    await generateExcel(session, pledges, { embedSignatures: true })
  );

  const visibleCount = pledges.filter((p) => !p.is_hidden).length;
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
        counts: {
          total: pledges.length,
          visible: visibleCount,
          hidden: pledges.length - visibleCount,
        },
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
            is_hidden: p.is_hidden,
            created_at: p.created_at,
            svg_file: `signatures/svg/${base}.svg`,
            png_file: `signatures/png/${base}.png`,
          };
        }),
      },
      null,
      2
    )
  );

  const svgFolder = zip.folder('signatures/svg');
  const pngFolder = zip.folder('signatures/png');

  for (let idx = 0; idx < pledges.length; idx++) {
    const p = pledges[idx];
    const base = buildSignatureFilenameBase(p, idx);
    const svgStandalone = buildStandaloneSignatureSvg(p.signature_strokes);
    svgFolder?.file(`${base}.svg`, svgStandalone);
    pngFolder?.file(`${base}.png`, renderSvgToPng(svgStandalone, 640));
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, Math.max(0, maxLen - 1)).trimEnd() + '…';
}

export function generateWallPosterSvg(
  session: SessionPublic,
  visiblePledges: PledgeRecord[],
  theme: ThemeMode,
  options?: { fixedRows?: number }
): string {
  const scheme = generateColorScheme({
    seedColor: session.seed_color,
    mode: theme,
    variant: 'expressive',
  });

  const width = 1920;
  const headerHeight = 164;
  const cols = Math.max(2, Math.min(8, session.grid_columns || 5));
  const totalRows = Math.max(
    options?.fixedRows ?? Math.max(session.grid_rows || 3, Math.ceil(Math.max(1, visiblePledges.length) / cols)),
    1
  );
  const padX = 56;
  const padY = 44;
  const gapX = 28;
  const gapY = 26;
  const cellWidth = (width - padX * 2 - gapX * (cols - 1)) / cols;
  const cellHeight = 250;
  const footerHeight = 48;
  const height = headerHeight + padY * 2 + totalRows * cellHeight + Math.max(0, totalRows - 1) * gapY + footerHeight;

  const bgSurface = theme === 'dark' ? scheme['surface'] : scheme['surface-container-lowest'];
  const cardBg = theme === 'dark' ? scheme['surface-container'] : scheme['surface-container-low'];
  const headerBg = theme === 'dark' ? scheme['primary-container'] : scheme['primary'];
  const headerBgEnd = theme === 'dark' ? scheme['secondary-container'] : scheme['secondary'];
  const headerText = theme === 'dark' ? scheme['on-primary-container'] : scheme['on-primary'];
  const inkColor = scheme['on-surface'];
  const subTextColor = scheme['on-surface-variant'];
  const borderColor = scheme['outline-variant'];
  const accentColor = theme === 'dark' ? scheme['primary'] : scheme['primary-container'];
  const accentText = theme === 'dark' ? scheme['on-primary'] : scheme['on-primary-container'];

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <defs>`,
    `    <linearGradient id="headerGrad" x1="0%" y1="0%" x2="100%" y2="0%">`,
    `      <stop offset="0%" stop-color="${headerBg}" />`,
    `      <stop offset="100%" stop-color="${headerBgEnd}" />`,
    `    </linearGradient>`,
    `  </defs>`,
    `  <rect width="${width}" height="${height}" fill="${bgSurface}" />`,
    `  <rect x="0" y="0" width="${width}" height="${headerHeight}" fill="url(#headerGrad)" />`,
    `  <rect x="0" y="${headerHeight - 4}" width="${width}" height="4" fill="${scheme['tertiary']}" />`,
  ];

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

  // Pledge count badge on right of header
  const badgeText = `${visiblePledges.length} ${visiblePledges.length === 1 ? 'Pledge' : 'Pledges'}`;
  parts.push(
    `  <rect x="${width - 252}" y="54" width="188" height="56" rx="28" fill="${accentColor}" />`,
    `  <text x="${width - 158}" y="90" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="22" fill="${accentText}">${escapeXml(badgeText)}</text>`
  );

  if (visiblePledges.length === 0) {
    parts.push(
      `  <text x="${width / 2}" y="${headerHeight + 240}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="500" font-size="28" fill="${subTextColor}">No visible pledges recorded in this session yet.</text>`
    );
  } else {
    visiblePledges.forEach((pledge, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cellX = padX + col * (cellWidth + gapX);
      const cellY = headerHeight + padY + row * (cellHeight + gapY);

      parts.push(
        `  <rect x="${cellX.toFixed(1)}" y="${cellY.toFixed(1)}" width="${cellWidth.toFixed(1)}" height="${cellHeight}" rx="20" fill="${cardBg}" stroke="${borderColor}" stroke-width="1.5" />`,
        `  <rect x="${(cellX + 16).toFixed(1)}" y="${(cellY + 14).toFixed(1)}" width="${(cellWidth - 32).toFixed(1)}" height="156" rx="14" fill="#FFFFFF" stroke="${borderColor}" stroke-opacity="0.35" stroke-width="1" />`
      );

      // Fit signature paths cleanly inside the white paper signature inset
      const sigBoxX = cellX + 24;
      const sigBoxY = cellY + 20;
      const sigBoxW = cellWidth - 48;
      const sigBoxH = 144;

      const vb = parseViewBox(pledge.signature_strokes.viewBox);
      const scale = Math.min(sigBoxW / vb.width, sigBoxH / vb.height);
      const renderedW = vb.width * scale;
      const renderedH = vb.height * scale;
      const offsetX = sigBoxX + (sigBoxW - renderedW) / 2 - vb.x * scale;
      const offsetY = sigBoxY + (sigBoxH - renderedH) / 2 - vb.y * scale;

      parts.push(
        `  <g transform="translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)}) scale(${scale.toFixed(5)})">`
      );
      for (const d of pledge.signature_strokes.paths) {
        parts.push(`    <path d="${d}" fill="#111827" />`);
      }
      parts.push(`  </g>`);

      // Subtle signature baseline divider
      const lineY = cellY + 184;
      parts.push(
        `  <line x1="${(cellX + 36).toFixed(1)}" y1="${lineY}" x2="${(cellX + cellWidth - 36).toFixed(1)}" y2="${lineY}" stroke="${borderColor}" stroke-width="1" stroke-opacity="0.6" />`
      );

      const centerX = cellX + cellWidth / 2;
      const displayName = pledge.name.toUpperCase();
      parts.push(
        `  <text x="${centerX.toFixed(1)}" y="${cellY + 212}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="16" letter-spacing="0.6" fill="${inkColor}">${escapeXml(truncateText(displayName, 28))}</text>`
      );

      if (pledge.organization) {
        parts.push(
          `  <text x="${centerX.toFixed(1)}" y="${cellY + 234}" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="400" font-size="13.5" fill="${subTextColor}">${escapeXml(truncateText(pledge.organization, 34))}</text>`
        );
      }
    });
  }

  parts.push(
    `  <text x="64" y="${height - 18}" font-family="Roboto, sans-serif" font-weight="400" font-size="14" fill="${subTextColor}">Session ID: ${escapeXml(session.id)}  •  Generated ${escapeXml(new Date().toISOString().slice(0, 10))}</text>`,
    `</svg>`
  );

  return parts.join('\n');
}

export function generateWallPosterPng(
  session: SessionPublic,
  visiblePledges: PledgeRecord[],
  theme: ThemeMode
): Buffer {
  const svg = generateWallPosterSvg(session, visiblePledges, theme);
  return renderSvgToPng(svg, 3840);
}

export async function generateWallPosterPdf(
  session: SessionPublic,
  visiblePledges: PledgeRecord[],
  theme: ThemeMode
): Promise<Buffer> {
  const cols = Math.max(2, Math.min(8, session.grid_columns || 5));
  const rows = Math.max(1, Math.min(6, session.grid_rows || 3));
  const perPage = cols * rows;

  const chunks: PledgeRecord[][] = [];
  if (visiblePledges.length === 0) {
    chunks.push([]);
  } else {
    for (let i = 0; i < visiblePledges.length; i += perPage) {
      chunks.push(visiblePledges.slice(i, i + perPage));
    }
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${session.title} — Pledge Wall`);
  pdfDoc.setCreator('WallWishes');

  for (const chunk of chunks) {
    const pageSvg = generateWallPosterSvg(session, chunk, theme, { fixedRows: rows });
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
