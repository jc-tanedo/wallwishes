import { sanitizeReviewText } from './review';
import { escapeXml } from './signature-vector';

export function buildPledgeDownloadFilename(options: {
  name: string;
  id: string;
  showName: boolean;
  kind: 'review' | 'signature';
  format: 'svg' | 'png';
}): string {
  const safeName = (options.showName ? options.name : '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || options.kind;
  return `${safeName}-${options.id.slice(0, 6)}.${options.format}`;
}

// Upper bounds in em, rounded up from the bundled Roboto Bold advances.
// Leave space for wider fallback glyphs when the SVG opens in a browser.
function glyphWidth(character: string): number {
  if (/[MWm@]/u.test(character)) return 1.05;
  if (/[A-Zw%&]/u.test(character)) return 0.82;
  if (/[iljt.,:;!']/u.test(character)) return 0.4;
  if (/[ -~]/u.test(character)) return 0.64;
  return 1.3;
}

function wrapReview(review: string, maxWidth: number, fontSize: number): string[] {
  const limit = maxWidth / fontSize;
  const lines: string[] = [];
  for (const paragraph of review.split(/\r?\n/u)) {
    let line = '';
    let width = 0;
    for (const word of paragraph.match(/\S+/gu) ?? []) {
      const letters = Array.from(word);
      const wordWidth = letters.reduce((sum, char) => sum + glyphWidth(char), 0);
      if (line && width + 0.32 + wordWidth > limit) {
        lines.push(line);
        line = '';
        width = 0;
      }
      if (line) {
        line += ' ';
        width += 0.32;
      }
      for (const letter of letters) {
        const advance = glyphWidth(letter);
        if (line && width + advance > limit) {
          lines.push(line);
          line = '';
          width = 0;
        }
        line += letter;
        width += advance;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function buildReviewSvg(
  review: string,
  rating?: number | null,
  options: { width?: number; height?: number; x?: number; y?: number; background?: string | null; inkColor?: string; accentColor?: string | null; compact?: boolean } = {}
): string {
  review = sanitizeReviewText(review);
  const width = options.width ?? 800;
  const height = options.height ?? 320;
  const horizontalPadding = Math.min(24, width * 0.08);
  const verticalPadding = Math.min(16, height * 0.08);
  const maxFontSize = Math.min(options.compact ? 27 : 42, width / 12, height / 5);
  const minFontSize = Math.min(6, maxFontSize);
  const hasRating = rating != null;
  const availableWidth = width - horizontalPadding * 2;
  const fits = (size: number, candidateLines: string[]) =>
    candidateLines.length * size * 1.25 + (hasRating ? size * 1.25 : 0) <= height - verticalPadding * 2;

  // Preserve paragraph breaks unless they alone would make the tile overflow.
  if (!fits(minFontSize, wrapReview(review, availableWidth, minFontSize))) {
    review = review.replace(/\s+/gu, ' ');
  }
  let fontSize = maxFontSize;
  let lines = wrapReview(review, availableWidth, fontSize);
  while (fontSize > minFontSize && !fits(fontSize, lines)) {
    fontSize = Math.max(minFontSize, fontSize - 0.5);
    lines = wrapReview(review, availableWidth, fontSize);
  }

  fontSize = Math.min(fontSize, (height - verticalPadding * 2) / ((lines.length + Number(hasRating)) * 1.25));
  const lineHeight = fontSize * 1.25;
  const textHeight = lines.length * lineHeight;
  const ratingHeight = hasRating ? fontSize * 1.25 : 0;
  const totalHeight = textHeight + ratingHeight;
  const top = Math.max(verticalPadding, (height - totalHeight) / 2);
  const startY = top + (hasRating ? ratingHeight : 0) + fontSize;
  const stars = Math.min(5, Math.max(0, rating ?? 0));
  const size = fontSize * 0.8;
  const starMarkup = hasRating
    ? `<g aria-label="${stars} out of 5 stars" fill="${escapeXml(options.accentColor ?? '#d97706')}">${Array.from({ length: stars }, (_, i) =>
        `<path transform="translate(${width / 2 + (i - stars / 2) * size} ${top}) scale(${size / 24})" d="M12 1L15 8L23 9L17 15L19 23L12 19L5 23L7 15L1 9L9 8Z"/>`
      ).join('')}</g>`
    : '';
  const linesMarkup = lines.map((line, index) => `<text x="${width / 2}" y="${startY + lineHeight * index}" text-anchor="middle" fill="${escapeXml(options.inkColor ?? '#27231d')}" font-family="Roboto,Arial,sans-serif" font-size="${fontSize}" font-weight="600">${escapeXml(line)}</text>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" x="${options.x ?? 0}" y="${options.y ?? 0}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${options.background ? `<rect width="100%" height="100%" rx="24" fill="${escapeXml(options.background)}"/>` : ''}${starMarkup}${linesMarkup}</svg>`;
}
