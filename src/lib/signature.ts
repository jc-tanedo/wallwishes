import type { SignatureStrokeData } from './types';

export const SIGNATURE_WIDTH = 800;
export const SIGNATURE_HEIGHT = 320;

export function createEmptySignature() {
  return {
    svg: '',
    strokeData: { width: SIGNATURE_WIDTH, height: SIGNATURE_HEIGHT, viewBox: `0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`, paths: [] },
  };
}

const SAFE_SVG_PATH_REGEX = /^[0-9eE.,+\-\sMmLlHhVvCcSsQqTtAaZz]+$/;

export function pointsToSvgPath(stroke: number[][]): string {
  if (!stroke.length) return '';

  if (stroke.length === 1) {
    const [x, y] = stroke[0];
    return `M ${x.toFixed(2)} ${y.toFixed(2)} a 1.5 1.5 0 1 0 3 0 a 1.5 1.5 0 1 0 -3 0 Z`;
  }

  const d: string[] = [
    'M',
    stroke[0][0].toFixed(2),
    stroke[0][1].toFixed(2),
    'Q',
  ];

  for (let i = 0; i < stroke.length; i++) {
    const [x0, y0] = stroke[i];
    const [x1, y1] = stroke[(i + 1) % stroke.length];
    d.push(
      x0.toFixed(2),
      y0.toFixed(2),
      ((x0 + x1) / 2).toFixed(2),
      ((y0 + y1) / 2).toFixed(2)
    );
  }

  d.push('Z');
  return d.join(' ');
}

export function sanitizeSvgPaths(rawPaths: string[]): string[] {
  const sanitized: string[] = [];
  for (const raw of rawPaths) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (!SAFE_SVG_PATH_REGEX.test(trimmed)) {
      throw new Error('Signature contains invalid SVG path characters');
    }
    sanitized.push(trimmed);
  }
  if (sanitized.length === 0) {
    throw new Error('Signature cannot be empty');
  }
  return sanitized;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function computePathsBounds(paths: string[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  // Each path output from pointsToSvgPath uses absolute coordinates M x y Q x y ... Z
  // Extract coordinate pairs safely across all numeric tokens.
  for (const path of paths) {
    const nums = path.match(/-?\d+(?:\.\d+)?/g);
    if (!nums) continue;
    // Special case: dot circle `a rx ry rot large sweep dx dy` starts with `M x y a 1.5 1.5 ...`
    if (path.includes(' a ')) {
      const mx = parseFloat(nums[0]);
      const my = parseFloat(nums[1]);
      if (Number.isFinite(mx) && Number.isFinite(my)) {
        minX = Math.min(minX, mx - 4);
        minY = Math.min(minY, my - 4);
        maxX = Math.max(maxX, mx + 4);
        maxY = Math.max(maxY, my + 4);
      }
      continue;
    }

    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = parseFloat(nums[i]);
      const y = parseFloat(nums[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { minX: 0, minY: 0, maxX: SIGNATURE_WIDTH, maxY: SIGNATURE_HEIGHT };
  }

  return { minX, minY, maxX, maxY };
}

export function computeFittedViewBox(paths: string[]): {
  viewBox: string;
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const b = computePathsBounds(paths);
  const pad = 20;
  let x = b.minX - pad;
  let y = b.minY - pad;
  let width = Math.max(120, b.maxX - b.minX + pad * 2);
  let height = Math.max(60, b.maxY - b.minY + pad * 2);

  // Enforce reasonable aspect ratio so super thin or tall signatures still look balanced
  const targetMinRatio = 1.6;
  if (width / height < targetMinRatio) {
    const newWidth = height * targetMinRatio;
    x = x - (newWidth - width) / 2;
    width = newWidth;
  }
  const targetMaxRatio = 4.2;
  if (width / height > targetMaxRatio) {
    const newHeight = width / targetMaxRatio;
    y = y - (newHeight - height) / 2;
    height = newHeight;
  }

  const rx = Number(x.toFixed(1));
  const ry = Number(y.toFixed(1));
  const rw = Number(width.toFixed(1));
  const rh = Number(height.toFixed(1));

  return {
    viewBox: `${rx} ${ry} ${rw} ${rh}`,
    x: rx,
    y: ry,
    width: rw,
    height: rh,
  };
}

export function buildSanitizedSignatureSvg(
  rawPaths: string[],
  inkColor = '#111827'
): { svg: string; strokeData: SignatureStrokeData } {
  const paths = sanitizeSvgPaths(rawPaths);
  const fitted = computeFittedViewBox(paths);

  const pathElements = paths
    .map((d) => `  <path d="${d}" fill="${inkColor}" />`)
    .join('\n');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fitted.viewBox}" fill="none">`,
    `  <rect x="${fitted.x}" y="${fitted.y}" width="${fitted.width}" height="${fitted.height}" fill="#FFFFFF" />`,
    pathElements,
    `</svg>`,
  ].join('\n');

  return {
    svg,
    strokeData: {
      width: fitted.width,
      height: fitted.height,
      viewBox: fitted.viewBox,
      paths,
    },
  };
}

export function buildStandaloneSignatureSvg(
  strokeData: SignatureStrokeData,
  options?: { background?: string; inkColor?: string }
): string {
  const background = options?.background ?? '#FFFFFF';
  const inkColor = options?.inkColor ?? '#111827';
  const vb = parseViewBox(strokeData.viewBox);
  const pathElements = strokeData.paths
    .map((d) => `  <path d="${d}" fill="${inkColor}" />`)
    .join('\n');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.width} ${vb.height}" fill="none">`,
    `  <rect x="${vb.x}" y="${vb.y}" width="${vb.width}" height="${vb.height}" fill="${background}" />`,
    pathElements,
    `</svg>`,
  ].join('\n');
}

export function parseViewBox(viewBox: string): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const parts = viewBox
    .trim()
    .split(/\s+/)
    .map((n) => parseFloat(n));
  if (parts.length === 4 && parts.every((n) => Number.isFinite(n) && (parts[2] > 0) && (parts[3] > 0))) {
    return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
  }
  return { x: 0, y: 0, width: SIGNATURE_WIDTH, height: SIGNATURE_HEIGHT };
}
