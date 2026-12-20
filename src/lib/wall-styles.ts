import { wallInk, wallColorsSchema, type WallColors } from './branding';
import { hashUnit, type WallStyle } from './engagement';
import {
  boardSvg as corkboardBoardSvg,
  corkboardBackground,
  noteBackground as corkboardNoteBackground,
  noteSvg as corkboardNoteSvg,
  noteTilt as corkboardNoteTilt,
} from './corkboard';

export type ThemedWallStyle = Exclude<WallStyle, 'classic'>;
export type SignatureAnimationStyle = 'default' | 'calligraphy' | 'foil' | 'plotter';
export type WallOverlayEffect = 'none' | 'gold-sheen' | 'blueprint-scan' | 'parchment-glow';

type Bezier = [number, number, number, number];

export interface PosterCardGeometry {
  maxCardWidth: number;
  insetX: number;
  top: number;
  sigHeightWithLabel: number;
  sigHeightNoLabel: number;
  labelOffsetY: number;
  footerBottomOffset: number;
}

export interface WallStyleSpec {
  id: ThemedWallStyle;
  label: string;
  boardSvg: (height: number, y?: number, colors?: WallColors) => string;
  cardSvg: (id: string, index: number, width: number, height: number, colors?: WallColors) => string;
  boardBackground: string;
  cardBackground: (id: string) => string;
  tilt: (id: string) => number;
  inkColor: string;
  nameColor: string;
  subTextColor: string;
  footerColor: string;
  boardTextColor: string;
  boardSubTextColor: string;
  maxWidthFactor: number;
  /** Safe bounds for reviews in the card SVG's 300 × 250 viewBox. */
  reviewFrame: { left: number; top: number; right: number; bottom: number };
  sigPadding: string;
  labelPadding: string;
  spotlightPadding: string;
  cardFilter: string;
  highlightFilter: string;
  spotlightBadgeStyle?: {
    backgroundColor: string;
    color: string;
    border?: string;
  };
  poster: PosterCardGeometry;
}

export interface MotionStage {
  initial: { opacity: number; scale?: number; x?: number; y?: number; rotate?: number };
  animate: {
    opacity: number;
    scale?: number | number[];
    x?: number | number[];
    y?: number | number[];
    rotate?: number | number[];
  };
  exit: { opacity: number; scale?: number; x?: number; y?: number; rotate?: number };
  transition: {
    duration?: number;
    delay?: number;
    ease?: Bezier | 'easeInOut' | 'easeOut';
    type?: 'spring';
    stiffness?: number;
    damping?: number;
    times?: number[];
  };
}

export interface CardMotionPose {
  opacity: number;
  x?: number | number[];
  y?: number | number[];
  scale?: number | number[];
  rotate?: number | number[];
  transition: {
    duration?: number;
    delay?: number;
    ease?: Bezier | 'easeInOut' | 'easeOut';
    type?: 'spring';
    stiffness?: number;
    damping?: number;
    times?: number[];
  };
}

export interface WallStyleAnimationSpec {
  pageTransition: MotionStage;
  spotlightEnter: MotionStage;
  landingTransition: {
    duration: number;
    ease: Bezier;
    times: number[];
  };
  signatureAnimation: SignatureAnimationStyle;
  transformOrigin: string;
  cardEnter: (index: number, baseTilt: number) => {
    initial: { opacity: number; scale?: number; x?: number; y?: number; rotate?: number };
    transition: { duration: number; delay: number; ease: Bezier };
  };
  cardHighlight: (baseTilt: number) => CardMotionPose;
  ambientSway: boolean;
  ambientSwayDuration: (pledgeId: string) => number;
  overlayEffect: WallOverlayEffect;
}

function toCssBackground(svg: string) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / 100% 100% no-repeat`;
}

// ---------- Pegboard ----------

function pegWoodGrain(): string {
  let seed = 211;
  const next = () => (seed = (seed * 16807) % 2147483647);
  return ['#9b6d3c', '#fae9cb', '#b8834d'].map((color) => {
    const streaks = Array.from({ length: 45 }, () => {
      const x = next() % 144;
      const y = next() % 72;
      const len = 18 + (next() % 36);
      return `M${x} ${y}h${len}`;
    });
    return `<path d="${streaks.join('')}" stroke="${color}" stroke-opacity=".18" stroke-width="1.2"/>`;
  }).join('');
}

const pegGrainPattern = pegWoodGrain();

function pegboardBoardSvg(height: number, y = 0, colors?: WallColors): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="pegboard" y="${y}" width="1920" height="${height}" viewBox="0 0 1920 ${height}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="peg-ply" x1="0%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stop-color="#edd9b8"/>
        <stop offset="52%" stop-color="#dec094"/>
        <stop offset="100%" stop-color="#cca674"/>
      </linearGradient>
      <linearGradient id="peg-frame" x1="0%" y1="0%" x2="100%" y2="65%">
        <stop offset="0%" stop-color="#f3d8b1"/>
        <stop offset="50%" stop-color="#c3894c"/>
        <stop offset="100%" stop-color="#8b5526"/>
      </linearGradient>
      <pattern id="peg-grain" patternUnits="userSpaceOnUse" width="144" height="72">${pegGrainPattern}</pattern>
      <pattern id="peg-holes" patternUnits="userSpaceOnUse" width="48" height="48">
        <circle cx="24" cy="24" r="5.3" fill="#6b4726" opacity=".42"/>
        <circle cx="24" cy="24.5" r="4.2" fill="#462a14" opacity=".88"/>
        <path d="M 19.8 25.4 A 4.6 4.6 0 0 0 28.2 25.4" fill="none" stroke="#f7e8cc" stroke-width="1.1" opacity=".72"/>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="${colors?.board_color ?? 'url(#peg-ply)'}"/>
    <rect width="100%" height="100%" fill="url(#peg-grain)"/>
    <rect width="100%" height="100%" fill="url(#peg-holes)"/>
    <rect width="100%" height="100%" fill="none" stroke="#5c3517" stroke-opacity=".28" stroke-width="62"/>
    <rect width="100%" height="100%" fill="none" stroke="#6f3f1b" stroke-width="48"/>
    <rect width="100%" height="100%" fill="none" stroke="url(#peg-frame)" stroke-width="42"/>
    <rect width="100%" height="100%" fill="none" stroke="#fce8c6" stroke-opacity=".68" stroke-width="6"/>
  </svg>`;
}

const pegTags = [
  { bg: '#e8cb9f', edge: '#c39a65' },
  { bg: '#fbf4e3', edge: '#d5c7aa' },
  { bg: '#f1d8ad', edge: '#caa572' },
  { bg: '#dde3cf', edge: '#b3bda0' },
  { bg: '#f3dbd5', edge: '#cca9a0' },
];

function pegboardTilt(id: string): number {
  return Math.round(hashUnit(id, 23) * 44 - 22) / 10;
}

function pegboardCardSvg(id: string, index: number, width: number, height: number, colors?: WallColors): string {
  const palette = pegTags[Math.floor(hashUnit(id, 7) * pegTags.length)];
  const tag = 'M 42 32 H 258 L 288 62 V 238 H 12 V 62 Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="wall-card wall-card-pegboard" width="${width}" height="${height}" viewBox="0 0 300 250" preserveAspectRatio="none">
    <defs>
      <radialGradient id="peg-brass-${index}" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stop-color="#fff4c4"/>
        <stop offset="48%" stop-color="#cca042"/>
        <stop offset="100%" stop-color="#6e4c14"/>
      </radialGradient>
    </defs>
    <path d="${tag}" transform="translate(3 5)" fill="#3b220d" opacity=".24"/>
    <path d="${tag}" fill="${colors?.card_color ?? palette.bg}" stroke="${colors?.accent_color ?? palette.edge}" stroke-width="1.5"/>
    <path d="M 45 38 H 255 L 281 64 V 231 H 19 V 64 Z" fill="none" stroke="${colors?.accent_color ?? palette.edge}" stroke-opacity=".55" stroke-width="1" stroke-dasharray="5 4"/>
    <path d="M 32 190 H 268" stroke="${colors?.accent_color ?? palette.edge}" stroke-opacity=".48" stroke-width="1"/>
    <circle cx="150" cy="48" r="10.5" fill="url(#peg-brass-${index})"/>
    <circle cx="150" cy="48" r="5" fill="#4f3117"/>
    <path d="M 146 16 L 147 44 M 154 16 L 153 44" stroke="#b99667" stroke-width="2" stroke-linecap="round"/>
    <circle cx="150" cy="14" r="5.5" fill="#3e2410" opacity=".32"/>
    <circle cx="150" cy="13" r="4.8" fill="url(#peg-brass-${index})"/>
    <path d="M 150 13 V 23 C 150 28 156 28 156 23" fill="none" stroke="#e4b756" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`;
}

// ---------- Guestbook ----------

function guestbookBoardSvg(height: number, y = 0, colors?: WallColors): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="guestbook" y="${y}" width="1920" height="${height}" viewBox="0 0 1920 ${height}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="gb-paper" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#faf5eb"/>
        <stop offset="55%" stop-color="#efe4cf"/>
        <stop offset="100%" stop-color="#e4d4b7"/>
      </linearGradient>
      <pattern id="gb-linen" patternUnits="userSpaceOnUse" width="24" height="24">
        <path d="M0 12h24M12 0v24" stroke="#b8a382" stroke-opacity=".14" stroke-width=".9"/>
        <path d="M0 4h24M4 0v24" stroke="#ffffff" stroke-opacity=".22" stroke-width=".6"/>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="${colors?.board_color ?? 'url(#gb-paper)'}"/>
    <rect width="100%" height="100%" fill="url(#gb-linen)"/>
    <rect width="100%" height="100%" fill="none" stroke="#8a724d" stroke-opacity=".2" stroke-width="34"/>
    <rect x="24" y="24" width="1872" height="${Math.max(40, height - 48)}" fill="none" stroke="#b79658" stroke-opacity=".55" stroke-width="2"/>
    <rect x="34" y="34" width="1852" height="${Math.max(20, height - 68)}" fill="none" stroke="#b79658" stroke-opacity=".34" stroke-width="1"/>
    <path d="M 34 54 L 54 34 M 1866 34 L 1886 54 M 34 ${height - 54} L 54 ${height - 34} M 1866 ${height - 34} L 1886 ${height - 54}" stroke="#b79658" stroke-opacity=".6" stroke-width="1.8"/>
  </svg>`;
}

const guestbookPapers = ['#fdfaf2', '#fbf5e8', '#f9f2e2', '#fefcf7'];
const guestbookWaxes = ['#942634', '#b8882e', '#2c5b43', '#2a416e', '#994b5d'];

function guestbookTilt(id: string): number {
  return Math.round(hashUnit(id, 23) * 18 - 9) / 10;
}

function guestbookCardSvg(id: string, index: number, width: number, height: number, colors?: WallColors): string {
  const paper = colors?.card_color ?? guestbookPapers[Math.floor(hashUnit(id, 7) * guestbookPapers.length)];
  const wax = colors?.accent_color ?? guestbookWaxes[Math.floor(hashUnit(id, 13) * guestbookWaxes.length)];
  return `<svg xmlns="http://www.w3.org/2000/svg" class="wall-card wall-card-guestbook" width="${width}" height="${height}" viewBox="0 0 300 250" preserveAspectRatio="none">
    <defs>
      <radialGradient id="gb-wax-${index}" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#fff4ea"/>
        <stop offset="30%" stop-color="${wax}"/>
        <stop offset="100%" stop-color="#2c0f14"/>
      </radialGradient>
    </defs>
    <rect x="11" y="13" width="280" height="226" rx="4" fill="#4f3d24" opacity=".18"/>
    <rect x="8" y="8" width="280" height="226" rx="3" fill="${paper}" stroke="#dfd1b8" stroke-width="1.2"/>
    <rect x="17" y="17" width="262" height="208" rx="1" fill="none" stroke="#c3a46a" stroke-opacity=".65" stroke-width="1"/>
    <rect x="21" y="21" width="254" height="200" fill="none" stroke="#c3a46a" stroke-opacity=".32" stroke-width=".8"/>
    <path d="M 21 31 L 31 21 M 265 21 L 275 31 M 21 211 L 31 221" stroke="#b99658" stroke-opacity=".65" stroke-width="1.2"/>
    <path d="M 38 178 H 236" stroke="#b8a484" stroke-opacity=".44" stroke-width=".9"/>
    <circle cx="260" cy="208" r="18" fill="#3a2815" opacity=".24"/>
    <path d="M 258 188 C 266 187 273 192 276 199 C 279 206 276 215 269 220 C 262 225 253 224 246 219 C 240 214 238 205 241 198 C 244 191 251 188 258 188 Z" fill="url(#gb-wax-${index})"/>
    <circle cx="258" cy="206" r="11.5" fill="none" stroke="#fff7e6" stroke-opacity=".34" stroke-width="1.2"/>
    <path d="M 258 199 L 263 206 L 258 213 L 253 206 Z" fill="none" stroke="#fff7e6" stroke-opacity=".42" stroke-width="1"/>
  </svg>`;
}

// ---------- Plaques (Wishing Ema) ----------

function plaquesBoardSvg(height: number, y = 0, colors?: WallColors): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="plaques" y="${y}" width="1920" height="${height}" viewBox="0 0 1920 ${height}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="plq-washi" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#f6efe2"/>
        <stop offset="55%" stop-color="#ebdcca"/>
        <stop offset="100%" stop-color="#dfc9aa"/>
      </linearGradient>
      <linearGradient id="plq-cedar" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#693e22"/>
        <stop offset="50%" stop-color="#875431"/>
        <stop offset="100%" stop-color="#5d361d"/>
      </linearGradient>
      <pattern id="plq-rack" patternUnits="userSpaceOnUse" width="240" height="276">
        <rect x="0" y="10" width="240" height="12" fill="#85522f" opacity=".24"/>
        <rect x="0" y="22" width="240" height="4" fill="#462511" opacity=".16"/>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="${colors?.board_color ?? 'url(#plq-washi)'}"/>
    <rect width="100%" height="100%" fill="url(#plq-rack)"/>
    <rect width="100%" height="100%" fill="none" stroke="#472713" stroke-opacity=".24" stroke-width="60"/>
    <rect width="100%" height="100%" fill="none" stroke="url(#plq-cedar)" stroke-width="42"/>
    <rect width="100%" height="100%" fill="none" stroke="#ebd1ae" stroke-opacity=".55" stroke-width="5"/>
  </svg>`;
}

const plaqueWoods = [
  { top: '#f7e4c4', bottom: '#e2bd89', trim: '#b7783e' },
  { top: '#f3dcb7', bottom: '#dab27c', trim: '#a96b34' },
  { top: '#faead0', bottom: '#e6c596', trim: '#bd8045' },
  { top: '#edd2a9', bottom: '#d2a66e', trim: '#a26530' },
];
const plaqueCords = ['#cc372d', '#d19728', '#c75975', '#345a8a', '#3b7352'];

function plaquesTilt(id: string): number {
  return Math.round(hashUnit(id, 23) * 40 - 20) / 10;
}

function plaquesCardSvg(id: string, index: number, width: number, height: number, colors?: WallColors): string {
  const wood = plaqueWoods[Math.floor(hashUnit(id, 7) * plaqueWoods.length)];
  const cord = colors?.accent_color ?? plaqueCords[Math.floor(hashUnit(id, 13) * plaqueCords.length)];
  const shape = 'M 150 30 L 284 64 V 236 H 16 V 64 Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="wall-card wall-card-plaques" width="${width}" height="${height}" viewBox="0 0 300 250" preserveAspectRatio="none">
    <defs>
      <linearGradient id="plq-wood-${index}" x1="0%" y1="0%" x2="95%" y2="100%">
        <stop offset="0%" stop-color="${colors?.card_color ?? wood.top}"/>
        <stop offset="100%" stop-color="${colors?.card_color ?? wood.bottom}"/>
      </linearGradient>
      <clipPath id="plq-clip-${index}">
        <path d="${shape}"/>
      </clipPath>
    </defs>
    <path d="${shape}" transform="translate(3 5)" fill="#3d210b" opacity=".24"/>
    <path d="${shape}" fill="url(#plq-wood-${index})" stroke="${colors?.accent_color ?? wood.trim}" stroke-width="1.5"/>
    <g clip-path="url(#plq-clip-${index})" opacity=".2">
      <path d="M 16 96 Q 150 86 284 98 M 16 142 Q 150 152 284 140 M 16 196 Q 150 186 284 198" fill="none" stroke="${colors?.accent_color ?? wood.trim}" stroke-width="1.4"/>
    </g>
    <path d="M 150 30 L 284 64 L 278 69 L 150 37 L 22 69 L 16 64 Z" fill="${colors?.accent_color ?? wood.trim}"/>
    <path d="M 150 37 L 276 69 M 150 37 L 24 69" fill="none" stroke="#fff4de" stroke-opacity=".75" stroke-width="1.2"/>
    <path d="M 150 43 L 274 74 V 227 H 26 V 74 Z" fill="none" stroke="#b9482e" stroke-opacity=".26" stroke-width="1.1"/>
    <circle cx="150" cy="52" r="5.5" fill="#4f2f16"/>
    <circle cx="150" cy="52" r="6.2" fill="none" stroke="#fff3da" stroke-opacity=".55" stroke-width="1"/>
    <path d="M 147 2 L 148 48 M 153 2 L 152 48" stroke="${cord}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M 150 42 C 139 36 135 45 147 47 C 137 51 141 59 150 48 C 159 59 163 51 153 47 C 165 45 161 36 150 42 Z" fill="${cord}"/>
    <circle cx="150" cy="46" r="3" fill="#fff3e6" opacity=".4"/>
  </svg>`;
}

// ---------- Gala (Gold Foil) ----------

function galaStars(): string {
  let seed = 313;
  const next = () => (seed = (seed * 16807) % 2147483647);
  const pts = Array.from({ length: 42 }, () => {
    const cx = next() % 1920;
    const cy = next() % 1080;
    const r = 1 + (next() % 2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f6da84" opacity=".22"/>`;
  });
  return pts.join('');
}

const galaStarDots = galaStars();

function galaBoardSvg(height: number, y = 0, colors?: WallColors): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="gala" y="${y}" width="1920" height="${height}" viewBox="0 0 1920 ${height}" preserveAspectRatio="none">
    <defs>
      <radialGradient id="gala-velvet" cx="50%" cy="42%" r="72%">
        <stop offset="0%" stop-color="#1a2546"/>
        <stop offset="55%" stop-color="#0d1326"/>
        <stop offset="100%" stop-color="#060a14"/>
      </radialGradient>
      <pattern id="gala-deco" patternUnits="userSpaceOnUse" width="64" height="64">
        <path d="M32 0L64 32L32 64L0 32Z" fill="none" stroke="#e3be60" stroke-opacity=".09" stroke-width="1"/>
        <circle cx="32" cy="32" r="1.4" fill="#f5d77f" opacity=".16"/>
      </pattern>
      <linearGradient id="gala-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff0b3"/>
        <stop offset="45%" stop-color="#dfaf42"/>
        <stop offset="100%" stop-color="#9e7420"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="${colors?.board_color ?? 'url(#gala-velvet)'}"/>
    <rect width="100%" height="100%" fill="url(#gala-deco)"/>
    ${galaStarDots}
    <rect x="20" y="20" width="1880" height="${Math.max(40, height - 40)}" fill="none" stroke="url(#gala-gold)" stroke-width="2.5" stroke-opacity=".72"/>
    <rect x="30" y="30" width="1860" height="${Math.max(20, height - 60)}" fill="none" stroke="#e8c663" stroke-width="1" stroke-opacity=".4"/>
    <path d="M 20 56 H 56 V 20 M 1864 20 V 56 H 1900 M 20 ${height - 56} H 56 V ${height - 20} M 1864 ${height - 20} V ${height - 56} H 1900" fill="none" stroke="#f5d77f" stroke-opacity=".68" stroke-width="1.8"/>
  </svg>`;
}

const galaVelvets = ['#0d1428', '#111830', '#0a1824', '#161326'];

function galaCardSvg(id: string, index: number, width: number, height: number, colors?: WallColors): string {
  const velvet = colors?.card_color ?? galaVelvets[Math.floor(hashUnit(id, 7) * galaVelvets.length)];
  const frame = 'M 20 12 H 280 L 288 20 V 230 L 280 238 H 20 L 12 230 V 20 Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="wall-card wall-card-gala" width="${width}" height="${height}" viewBox="0 0 300 250" preserveAspectRatio="none">
    <defs>
      <linearGradient id="gala-foil-${index}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff1b8"/>
        <stop offset="35%" stop-color="#dfb14b"/>
        <stop offset="70%" stop-color="#9e7421"/>
        <stop offset="100%" stop-color="${colors?.accent_color ?? '#f6da84'}"/>
      </linearGradient>
    </defs>
    <path d="${frame}" transform="translate(3 6)" fill="#02040a" opacity=".55"/>
    <path d="${frame}" fill="${velvet}" stroke="${colors?.accent_color ?? `url(#gala-foil-${index})`}" stroke-width="2"/>
    <rect x="20" y="20" width="260" height="210" fill="none" stroke="${colors?.accent_color ?? `url(#gala-foil-${index})`}" stroke-opacity=".55" stroke-width="1"/>
    <path d="M 16 32 H 32 V 16 M 268 16 V 32 H 284 M 16 218 H 32 V 234 M 268 234 V 218 H 284" fill="none" stroke="${colors?.accent_color ?? '#f6da84'}" stroke-opacity=".8" stroke-width="1.3"/>
    <path d="M 42 182 H 258" stroke="${colors?.accent_color ?? `url(#gala-foil-${index})`}" stroke-opacity=".35" stroke-width=".9"/>
    <path d="M 150 6 L 156 12 L 150 18 L 144 12 Z" fill="${colors?.accent_color ?? '#f6da84'}"/>
    <path d="M 150 232 L 156 238 L 150 244 L 144 238 Z" fill="${colors?.accent_color ?? '#f6da84'}"/>
  </svg>`;
}

// ---------- Blueprint ----------

function blueprintBoardSvg(height: number, y = 0, colors?: WallColors): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="blueprint" y="${y}" width="1920" height="${height}" viewBox="0 0 1920 ${height}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="bp-cyan" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0f4985"/>
        <stop offset="55%" stop-color="#0b3768"/>
        <stop offset="100%" stop-color="#082a4f"/>
      </linearGradient>
      <pattern id="bp-grid" patternUnits="userSpaceOnUse" width="80" height="80">
        <path d="M16 0v80M32 0v80M48 0v80M64 0v80M0 16h80M0 32h80M0 48h80M0 64h80" fill="none" stroke="#a9d7ff" stroke-opacity=".11" stroke-width=".8"/>
        <path d="M80 0H0V80" fill="none" stroke="#d8efff" stroke-opacity=".24" stroke-width="1.2"/>
        <path d="M37 40h6M40 37v6" stroke="#d8efff" stroke-opacity=".22" stroke-width=".9"/>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="${colors?.board_color ?? 'url(#bp-cyan)'}"/>
    <rect width="100%" height="100%" fill="url(#bp-grid)"/>
    <rect x="20" y="20" width="1880" height="${Math.max(40, height - 40)}" fill="none" stroke="#cbe6ff" stroke-opacity=".75" stroke-width="2"/>
    <rect x="28" y="28" width="1864" height="${Math.max(24, height - 56)}" fill="none" stroke="#cbe6ff" stroke-opacity=".35" stroke-width="1"/>
    <circle cx="44" cy="44" r="6" fill="none" stroke="#d6edff" stroke-opacity=".7" stroke-width="1.2"/>
    <path d="M 35 44 H 53 M 44 35 V 53" stroke="#d6edff" stroke-opacity=".7" stroke-width="1.1"/>
    <circle cx="1876" cy="44" r="6" fill="none" stroke="#d6edff" stroke-opacity=".7" stroke-width="1.2"/>
    <path d="M 1867 44 H 1885 M 1876 35 V 53" stroke="#d6edff" stroke-opacity=".7" stroke-width="1.1"/>
  </svg>`;
}

function blueprintCardSvg(id: string, index: number, width: number, height: number, colors?: WallColors): string {
  const variant = Math.floor(hashUnit(id, 7) * 3);
  const bgOpacity = variant === 0 ? '.80' : variant === 1 ? '.74' : '.86';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="wall-card wall-card-blueprint" width="${width}" height="${height}" viewBox="0 0 300 250" preserveAspectRatio="none">
    <defs>
      <pattern id="bp-card-grid-${index}" patternUnits="userSpaceOnUse" width="20" height="20">
        <path d="M20 0H0V20" fill="none" stroke="#9cd0ff" stroke-opacity=".12" stroke-width=".7"/>
      </pattern>
    </defs>
    <rect x="10" y="10" width="280" height="230" fill="${colors?.card_color ?? '#09305c'}" fill-opacity="${colors?.card_color ? 1 : bgOpacity}" stroke="${colors?.accent_color ?? '#bfe2ff'}" stroke-opacity=".82" stroke-width="1.3"/>
    <rect x="10" y="10" width="280" height="230" fill="url(#bp-card-grid-${index})"/>
    <path d="M 10 24 V 10 H 24 M 276 10 H 290 V 24 M 10 226 V 240 H 24 M 276 240 H 290 V 226" fill="none" stroke="#ffffff" stroke-opacity=".92" stroke-width="1.8"/>
    <path d="M 18 22 H 48 M 18 19 V 25 M 33 20 V 24 M 48 19 V 25" stroke="${colors?.accent_color ?? '#bfe2ff'}" stroke-opacity=".68" stroke-width="1"/>
    <circle cx="280" cy="22" r="2.8" fill="none" stroke="${colors?.accent_color ?? '#bfe2ff'}" stroke-opacity=".75" stroke-width="1"/>
    <path d="M 22 184 H 278" stroke="#a8d5ff" stroke-opacity=".44" stroke-width="1" stroke-dasharray="6 3"/>
  </svg>`;
}

const WALL_STYLE_SPECS: Record<ThemedWallStyle, WallStyleSpec> = {
  corkboard: {
    id: 'corkboard',
    reviewFrame: { left: 28, top: 42, right: 272, bottom: 220 },
    label: 'Corkboard',
    boardSvg: corkboardBoardSvg,
    cardSvg: corkboardNoteSvg,
    boardBackground: corkboardBackground,
    cardBackground: corkboardNoteBackground,
    tilt: corkboardNoteTilt,
    inkColor: '#111827',
    nameColor: '#111827',
    subTextColor: '#392817',
    footerColor: '#392817',
    boardTextColor: '#2d1607',
    boardSubTextColor: '#4c2810',
    maxWidthFactor: 145,
    sigPadding: '15cqh 9% 6cqh',
    labelPadding: '0 10% 9cqh',
    spotlightPadding: '6rem 3rem 4rem',
    cardFilter: 'drop-shadow(3px 6px 4px #38150366)',
    highlightFilter: 'drop-shadow(4px 8px 10px #38150388)',
    poster: {
      maxCardWidth: 320,
      insetX: 20,
      top: 40,
      sigHeightWithLabel: 138,
      sigHeightNoLabel: 176,
      labelOffsetY: -12,
      footerBottomOffset: 40,
    },
  },
  pegboard: {
    id: 'pegboard',
    reviewFrame: { left: 30, top: 67, right: 270, bottom: 226 },
    label: 'Pegboard',
    boardSvg: pegboardBoardSvg,
    cardSvg: pegboardCardSvg,
    boardBackground: toCssBackground(pegboardBoardSvg(1080)),
    cardBackground: (id: string) => toCssBackground(pegboardCardSvg(id, 0, 300, 250)),
    tilt: pegboardTilt,
    inkColor: '#24190f',
    nameColor: '#24190f',
    subTextColor: '#5a422b',
    footerColor: '#4a3119',
    boardTextColor: '#3d2814',
    boardSubTextColor: '#5e4024',
    maxWidthFactor: 145,
    sigPadding: '24cqh 10% 4cqh',
    labelPadding: '0 10% 8cqh',
    spotlightPadding: '7rem 3rem 3rem',
    cardFilter: 'drop-shadow(2px 6px 5px rgba(59, 34, 13, 0.34))',
    highlightFilter: 'drop-shadow(4px 10px 12px rgba(59, 34, 13, 0.46))',
    poster: {
      maxCardWidth: 320,
      insetX: 24,
      top: 64,
      sigHeightWithLabel: 124,
      sigHeightNoLabel: 162,
      labelOffsetY: -10,
      footerBottomOffset: 38,
    },
  },
  guestbook: {
    id: 'guestbook',
    reviewFrame: { left: 32, top: 30, right: 236, bottom: 215 },
    label: 'Guestbook',
    boardSvg: guestbookBoardSvg,
    cardSvg: guestbookCardSvg,
    boardBackground: toCssBackground(guestbookBoardSvg(1080)),
    cardBackground: (id: string) => toCssBackground(guestbookCardSvg(id, 0, 300, 250)),
    tilt: guestbookTilt,
    inkColor: '#1b2845',
    nameColor: '#231d16',
    subTextColor: '#6b5842',
    footerColor: '#5c4a35',
    boardTextColor: '#2f261c',
    boardSubTextColor: '#6a5842',
    maxWidthFactor: 155,
    sigPadding: '12cqh 10% 4cqh',
    labelPadding: '0 16% 10cqh',
    spotlightPadding: '4rem 3.5rem 4rem',
    cardFilter: 'drop-shadow(2px 5px 6px rgba(62, 46, 26, 0.22))',
    highlightFilter: 'drop-shadow(4px 10px 14px rgba(62, 46, 26, 0.35))',
    poster: {
      maxCardWidth: 332,
      insetX: 26,
      top: 28,
      sigHeightWithLabel: 146,
      sigHeightNoLabel: 184,
      labelOffsetY: -14,
      footerBottomOffset: 38,
    },
  },
  plaques: {
    id: 'plaques',
    reviewFrame: { left: 34, top: 78, right: 266, bottom: 222 },
    label: 'Plaques',
    boardSvg: plaquesBoardSvg,
    cardSvg: plaquesCardSvg,
    boardBackground: toCssBackground(plaquesBoardSvg(1080)),
    cardBackground: (id: string) => toCssBackground(plaquesCardSvg(id, 0, 300, 250)),
    tilt: plaquesTilt,
    inkColor: '#1f1712',
    nameColor: '#2a1910',
    subTextColor: '#6a452b',
    footerColor: '#4c2d19',
    boardTextColor: '#3d2415',
    boardSubTextColor: '#6a442c',
    maxWidthFactor: 142,
    sigPadding: '28cqh 10% 4cqh',
    labelPadding: '0 10% 9cqh',
    spotlightPadding: '7.5rem 3rem 3rem',
    cardFilter: 'drop-shadow(2px 6px 5px rgba(61, 33, 11, 0.32))',
    highlightFilter: 'drop-shadow(4px 10px 12px rgba(61, 33, 11, 0.45))',
    poster: {
      maxCardWidth: 320,
      insetX: 26,
      top: 72,
      sigHeightWithLabel: 116,
      sigHeightNoLabel: 152,
      labelOffsetY: -12,
      footerBottomOffset: 38,
    },
  },
  gala: {
    id: 'gala',
    reviewFrame: { left: 35, top: 35, right: 265, bottom: 215 },
    label: 'Gala',
    boardSvg: galaBoardSvg,
    cardSvg: galaCardSvg,
    boardBackground: toCssBackground(galaBoardSvg(1080)),
    cardBackground: (id: string) => toCssBackground(galaCardSvg(id, 0, 300, 250)),
    tilt: () => 0,
    inkColor: '#f5d77f',
    nameColor: '#fae5a2',
    subTextColor: '#bfa76a',
    footerColor: '#c9b47a',
    boardTextColor: '#f5e2a8',
    boardSubTextColor: '#c5ae74',
    maxWidthFactor: 155,
    sigPadding: '12cqh 10% 4cqh',
    labelPadding: '0 10% 10cqh',
    spotlightPadding: '4rem 3.5rem 4rem',
    cardFilter: 'drop-shadow(0 8px 14px rgba(2, 4, 12, 0.55))',
    highlightFilter: 'drop-shadow(0 0 18px rgba(245, 215, 127, 0.42))',
    spotlightBadgeStyle: {
      backgroundColor: 'rgba(245, 215, 127, 0.14)',
      color: '#fae5a2',
      border: '1px solid rgba(245, 215, 127, 0.45)',
    },
    poster: {
      maxCardWidth: 332,
      insetX: 26,
      top: 26,
      sigHeightWithLabel: 148,
      sigHeightNoLabel: 186,
      labelOffsetY: -14,
      footerBottomOffset: 38,
    },
  },
  blueprint: {
    id: 'blueprint',
    reviewFrame: { left: 25, top: 31, right: 275, bottom: 225 },
    label: 'Blueprint',
    boardSvg: blueprintBoardSvg,
    cardSvg: blueprintCardSvg,
    boardBackground: toCssBackground(blueprintBoardSvg(1080)),
    cardBackground: (id: string) => toCssBackground(blueprintCardSvg(id, 0, 300, 250)),
    tilt: () => 0,
    inkColor: '#f2f8ff',
    nameColor: '#ffffff',
    subTextColor: '#a8d4ff',
    footerColor: '#b8dcff',
    boardTextColor: '#eaf5ff',
    boardSubTextColor: '#9fc7ef',
    maxWidthFactor: 155,
    sigPadding: '12cqh 9% 4cqh',
    labelPadding: '0 10% 9cqh',
    spotlightPadding: '4rem 3.5rem 4rem',
    cardFilter: 'drop-shadow(0 4px 10px rgba(3, 18, 38, 0.4))',
    highlightFilter: 'drop-shadow(0 0 16px rgba(168, 212, 255, 0.48))',
    spotlightBadgeStyle: {
      backgroundColor: 'rgba(184, 220, 255, 0.14)',
      color: '#eaf5ff',
      border: '1px solid rgba(184, 220, 255, 0.45)',
    },
    poster: {
      maxCardWidth: 332,
      insetX: 24,
      top: 26,
      sigHeightWithLabel: 146,
      sigHeightNoLabel: 184,
      labelOffsetY: -12,
      footerBottomOffset: 38,
    },
  },
};

export function getWallStyleCardPresentation(
  style: WallStyleSpec,
  pledgeId: string,
  highlighted: boolean
) {
  let background: string | undefined;
  return {
    get background() { return (background ??= style.cardBackground(pledgeId)); },
    tilt: style.tilt(pledgeId),
    inkColor: style.inkColor,
    nameColor: style.nameColor,
    subTextColor: style.subTextColor,
    filter: highlighted ? style.highlightFilter : style.cardFilter,
    sigPadding: style.sigPadding,
    labelPadding: style.labelPadding,
  };
}

// Scale the same SVG bounds to fixed tiles and content-sized, scrolling spotlights.
export function getReviewGrid(style: WallStyleSpec | null) {
  if (!style) return undefined;
  const { left, right, top, bottom } = style.reviewFrame;
  return {
    display: 'grid',
    gridTemplateColumns: `${left}fr ${right - left}fr ${300 - right}fr`,
    gridTemplateRows: `${top}fr ${bottom - top}fr ${250 - bottom}fr`,
  };
}

export function getWallStyle(style: WallStyle | undefined | null, custom?: WallColors): WallStyleSpec | null {
  if (!style || style === 'classic') return null;
  const spec = WALL_STYLE_SPECS[style];
  if (!spec || !custom) return spec ?? null;
  const colors = wallColorsSchema.safeParse(custom).data;
  if (!colors || !Object.values(colors).some(Boolean)) return spec;

  const ink = wallInk(colors);
  const boardSvg = (height: number, y = 0) => spec.boardSvg(height, y, colors);
  const cardSvg: WallStyleSpec['cardSvg'] = (id, index, width, height) =>
    spec.cardSvg(id, index, width, height, colors);
  return {
    ...spec,
    boardSvg,
    cardSvg,
    boardBackground: colors.board_color ? toCssBackground(boardSvg(1080)) : spec.boardBackground,
    cardBackground: (id) => toCssBackground(cardSvg(id, 0, 300, 250)),
    inkColor: ink ?? spec.inkColor,
    nameColor: ink ?? spec.nameColor,
    subTextColor: ink ?? spec.subTextColor,
  };
}

const CLASSIC_EASE: Bezier = [0.2, 0, 0, 1];
const SMOOTH_OUT: Bezier = [0.22, 1, 0.36, 1];
const GALA_EASE: Bezier = [0.16, 1, 0.3, 1];
const SNAP_EASE: Bezier = [0.19, 1, 0.22, 1];
const LANDING_EASE: Bezier = [0.4, 0, 0.2, 1];

export function getWallStyleAnimation(
  style: WallStyle | undefined | null,
  reducedMotion: boolean
): WallStyleAnimationSpec {
  const resolvedStyle: WallStyle = style ?? 'classic';
  const transformOrigin =
    resolvedStyle === 'pegboard'
      ? '50% 8%'
      : resolvedStyle === 'plaques'
        ? '50% 6%'
        : resolvedStyle === 'corkboard'
          ? '50% 10%'
          : '50% 50%';
  const signatureAnimation: SignatureAnimationStyle =
    resolvedStyle === 'guestbook' || resolvedStyle === 'plaques'
      ? 'calligraphy'
      : resolvedStyle === 'gala'
        ? 'foil'
        : resolvedStyle === 'blueprint'
          ? 'plotter'
          : 'default';

  if (reducedMotion) {
    return {
      pageTransition: {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.18 },
      },
      spotlightEnter: {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.18 },
      },
      landingTransition: { duration: 0.2, ease: CLASSIC_EASE, times: [0, 0.5, 1] },
      signatureAnimation,
      transformOrigin,
      cardEnter: (_index, baseTilt) => ({
        initial: { opacity: 0, rotate: baseTilt },
        transition: { duration: 0.18, delay: 0, ease: CLASSIC_EASE },
      }),
      cardHighlight: (baseTilt) => ({
        opacity: 1,
        rotate: baseTilt,
        transition: { duration: 0.18 },
      }),
      ambientSway: false,
      ambientSwayDuration: () => 5,
      overlayEffect: 'none',
    };
  }

  switch (resolvedStyle) {
    case 'corkboard':
      return {
        pageTransition: {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          exit: { opacity: 0, y: -10 },
          transition: { duration: 0.34, ease: SMOOTH_OUT },
        },
        spotlightEnter: {
          initial: { opacity: 0, scale: 0.82, y: -22, rotate: -4 },
          animate: { opacity: 1, scale: 1, y: 0, rotate: [0, -1.8, 0.9, 0] },
          exit: { opacity: 0 },
          transition: { duration: 0.56, ease: SMOOTH_OUT },
        },
        landingTransition: { duration: 0.46, ease: SMOOTH_OUT, times: [0, 0.45, 1] },
        signatureAnimation: 'default',
        transformOrigin,
        cardEnter: (index, baseTilt) => ({
          initial: { opacity: 0, scale: 0.9, y: -14, rotate: baseTilt - 3 },
          transition: { duration: 0.38, delay: (index % 12) * 0.03, ease: SMOOTH_OUT },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          x: 0,
          y: 0,
          scale: [1, 1.07, 1.03],
          rotate: [baseTilt, baseTilt - 4, baseTilt + 3, baseTilt - 1.2, baseTilt],
          transition: { duration: 0.85, ease: SMOOTH_OUT },
        }),
        ambientSway: false,
        ambientSwayDuration: () => 5,
        overlayEffect: 'none',
      };

    case 'pegboard':
      return {
        pageTransition: {
          initial: { opacity: 0, y: -10 },
          animate: { opacity: 1, y: 0 },
          exit: { opacity: 0, y: 10 },
          transition: { duration: 0.35, ease: SMOOTH_OUT },
        },
        spotlightEnter: {
          initial: { opacity: 0, y: -34, scale: 0.9, rotate: -8 },
          animate: { opacity: 1, y: 0, scale: 1, rotate: [-6, 4.5, -2.2, 0.8, 0] },
          exit: { opacity: 0 },
          transition: { duration: 0.72, ease: SMOOTH_OUT },
        },
        landingTransition: { duration: 0.5, ease: SMOOTH_OUT, times: [0, 0.45, 1] },
        signatureAnimation: 'default',
        transformOrigin,
        cardEnter: (index, baseTilt) => ({
          initial: { opacity: 0, y: -18, scale: 0.94, rotate: baseTilt - 5 },
          transition: { duration: 0.44, delay: (index % 12) * 0.035, ease: SMOOTH_OUT },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          x: 0,
          y: 0,
          scale: [1, 1.05, 1.02],
          rotate: [baseTilt, baseTilt - 5.5, baseTilt + 4, baseTilt - 2, baseTilt],
          transition: { duration: 0.95, ease: SMOOTH_OUT },
        }),
        ambientSway: false,
        ambientSwayDuration: () => 5,
        overlayEffect: 'none',
      };

    case 'guestbook':
      return {
        pageTransition: {
          initial: { opacity: 0, x: 24, scale: 0.98 },
          animate: { opacity: 1, x: 0, scale: 1 },
          exit: { opacity: 0, x: -24, scale: 0.98 },
          transition: { duration: 0.44, ease: SMOOTH_OUT },
        },
        spotlightEnter: {
          initial: { opacity: 0, y: 20, scale: 0.94 },
          animate: { opacity: 1, y: 0, scale: 1 },
          exit: { opacity: 0 },
          transition: { duration: 0.48, ease: SMOOTH_OUT },
        },
        landingTransition: { duration: 0.52, ease: SMOOTH_OUT, times: [0, 0.45, 1] },
        signatureAnimation: 'calligraphy',
        transformOrigin,
        cardEnter: (index, baseTilt) => ({
          initial: { opacity: 0, y: 12, scale: 0.96, rotate: baseTilt },
          transition: { duration: 0.42, delay: (index % 12) * 0.035, ease: SMOOTH_OUT },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          x: 0,
          y: [0, -4, -2],
          scale: [1, 1.045, 1.03],
          rotate: baseTilt,
          transition: { duration: 0.65, ease: SMOOTH_OUT },
        }),
        ambientSway: false,
        ambientSwayDuration: () => 5,
        overlayEffect: 'parchment-glow',
      };

    case 'plaques':
      return {
        pageTransition: {
          initial: { opacity: 0, y: -8 },
          animate: { opacity: 1, y: 0 },
          exit: { opacity: 0, y: 8 },
          transition: { duration: 0.4, ease: SMOOTH_OUT },
        },
        spotlightEnter: {
          initial: { opacity: 0, y: -26, scale: 0.9, rotate: -7 },
          animate: { opacity: 1, y: 0, scale: 1, rotate: [-5, 3.8, -1.8, 0.7, 0] },
          exit: { opacity: 0 },
          transition: { duration: 0.78, ease: SMOOTH_OUT },
        },
        landingTransition: { duration: 0.54, ease: SMOOTH_OUT, times: [0, 0.45, 1] },
        signatureAnimation: 'calligraphy',
        transformOrigin,
        cardEnter: (index, baseTilt) => ({
          initial: { opacity: 0, y: -14, rotate: baseTilt - 4 },
          transition: { duration: 0.46, delay: (index % 12) * 0.04, ease: SMOOTH_OUT },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          x: 0,
          y: 0,
          scale: [1, 1.05, 1.02],
          rotate: [baseTilt, baseTilt - 5, baseTilt + 3.5, baseTilt - 1.5, baseTilt],
          transition: { duration: 1.05, ease: SMOOTH_OUT },
        }),
        ambientSway: true,
        ambientSwayDuration: (pledgeId: string) => 4.2 + hashUnit(pledgeId, 41) * 2.2,
        overlayEffect: 'none',
      };

    case 'gala':
      return {
        pageTransition: {
          initial: { opacity: 0, scale: 0.97 },
          animate: { opacity: 1, scale: 1 },
          exit: { opacity: 0, scale: 1.01 },
          transition: { duration: 0.46, ease: GALA_EASE },
        },
        spotlightEnter: {
          initial: { opacity: 0, scale: 0.88, y: 24 },
          animate: { opacity: 1, scale: 1, y: 0 },
          exit: { opacity: 0 },
          transition: { duration: 0.56, ease: GALA_EASE },
        },
        landingTransition: { duration: 0.55, ease: GALA_EASE, times: [0, 0.45, 1] },
        signatureAnimation: 'foil',
        transformOrigin,
        cardEnter: (index, baseTilt) => ({
          initial: { opacity: 0, y: 14, scale: 0.95, rotate: baseTilt },
          transition: { duration: 0.46, delay: (index % 12) * 0.04, ease: GALA_EASE },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          x: 0,
          y: [0, -5, -2],
          scale: [1, 1.05, 1.03],
          rotate: baseTilt,
          transition: { duration: 0.7, ease: GALA_EASE },
        }),
        ambientSway: false,
        ambientSwayDuration: () => 5,
        overlayEffect: 'gold-sheen',
      };

    case 'blueprint':
      return {
        pageTransition: {
          initial: { opacity: 0, x: 16 },
          animate: { opacity: 1, x: 0 },
          exit: { opacity: 0, x: -16 },
          transition: { duration: 0.28, ease: SNAP_EASE },
        },
        spotlightEnter: {
          initial: { opacity: 0, scale: 0.93 },
          animate: { opacity: 1, scale: 1 },
          exit: { opacity: 0 },
          transition: { duration: 0.28, ease: SNAP_EASE },
        },
        landingTransition: { duration: 0.34, ease: SNAP_EASE, times: [0, 0.45, 1] },
        signatureAnimation: 'plotter',
        transformOrigin,
        cardEnter: (index, baseTilt) => ({
          initial: { opacity: 0, scale: 0.95, rotate: baseTilt },
          transition: { duration: 0.26, delay: (index % 12) * 0.025, ease: SNAP_EASE },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          x: 0,
          y: 0,
          scale: [1, 1.04, 1.02],
          rotate: baseTilt,
          transition: { duration: 0.4, ease: SNAP_EASE },
        }),
        ambientSway: false,
        ambientSwayDuration: () => 5,
        overlayEffect: 'blueprint-scan',
      };

    case 'classic':
    default:
      return {
        pageTransition: {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          exit: { opacity: 0, y: -10 },
          transition: { duration: 0.35, ease: CLASSIC_EASE },
        },
        spotlightEnter: {
          initial: { opacity: 0, scale: 0.84, y: 32 },
          animate: { opacity: 1, scale: 1, y: 0 },
          exit: { opacity: 0 },
          transition: { type: 'spring', stiffness: 280, damping: 24 },
        },
        landingTransition: { duration: 0.48, ease: LANDING_EASE, times: [0, 0.45, 1] },
        signatureAnimation: 'default',
        transformOrigin,
        cardEnter: (_index, baseTilt) => ({
          initial: { opacity: 0, rotate: baseTilt },
          transition: { duration: 0.25, delay: 0, ease: CLASSIC_EASE },
        }),
        cardHighlight: (baseTilt) => ({
          opacity: 1,
          scale: 1.04,
          rotate: baseTilt,
          transition: { duration: 0.35, ease: CLASSIC_EASE },
        }),
        ambientSway: false,
        ambientSwayDuration: () => 5,
        overlayEffect: 'none',
      };
  }
}
