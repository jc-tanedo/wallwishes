import { parseViewBox } from './signature';
import type { SignatureStrokeData } from './types';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, Math.max(0, maxLen - 1)).trimEnd() + '…';
}

export function fitSignatureSvg(
  strokes: SignatureStrokeData,
  box: { x: number; y: number; width: number; height: number },
  ink: string
): string {
  const view = parseViewBox(strokes.viewBox);
  const scale = Math.min(box.width / view.width, box.height / view.height);
  const x = box.x + (box.width - view.width * scale) / 2 - view.x * scale;
  const y = box.y + (box.height - view.height * scale) / 2 - view.y * scale;
  return [
    `  <g transform="translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(5)})">`,
    ...strokes.paths.map((path) => `    <path d="${escapeXml(path)}" fill="${escapeXml(ink)}" />`),
    '  </g>',
  ].join('\n');
}
