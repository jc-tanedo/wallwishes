import type { WallColors } from './branding';
import { hashUnit } from './engagement';

// The live wall and the offline poster renderer use the same self-contained SVG artwork.
function background(svg: string) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / 100% 100% no-repeat`;
}

function corkGrain() {
  let seed = 173;
  const next = () => (seed = (seed * 16807) % 2147483647);
  return ['#73300e', '#ffe0aa', '#8f471e', '#f9bd87'].map((color) => {
    const flecks = Array.from({ length: 200 }, () =>
      `M${next() % 72} ${next() % 72}l${next() % 5 - 2} ${1 + next() % 3}`
    );
    return `<path d="${flecks.join('')}" stroke="${color}" stroke-opacity=".28" stroke-width="1.4"/>`;
  }).join('');
}

const grain = corkGrain();
export function boardSvg(height: number, y = 0, colors?: WallColors) {
  return `<svg xmlns="http://www.w3.org/2000/svg" id="corkboard" y="${y}" width="1920" height="${height}" viewBox="0 0 1920 ${height}" preserveAspectRatio="none">
    <defs>
      <pattern id="grain" patternUnits="userSpaceOnUse" width="72" height="72">${grain}</pattern>
      <linearGradient id="cork" x2="85%" y2="100%"><stop stop-color="#e3a575"/><stop offset="1" stop-color="#b86e41"/></linearGradient>
      <linearGradient id="wood" x2="100%" y2="65%"><stop stop-color="#ffe0b3"/><stop offset=".48" stop-color="#d4975a"/><stop offset="1" stop-color="#aa642f"/></linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="${colors?.board_color ?? 'url(#cork)'}"/>
    <rect width="100%" height="100%" fill="url(#grain)" stroke="#55210b" stroke-opacity=".28" stroke-width="62"/>
    <rect width="100%" height="100%" fill="none" stroke="#713914" stroke-width="50"/>
    <rect width="100%" height="100%" fill="none" stroke="url(#wood)" stroke-width="44"/>
    <rect width="100%" height="100%" fill="none" stroke="#ffe0bb" stroke-opacity=".7" stroke-width="8"/>
  </svg>`;
}

export const corkboardBackground = background(boardSvg(1080));
const papers = ['#ffdf79', '#c9e59d', '#fbfaf5', '#ffac72', '#81d6fa', '#ff9abb', '#fff1b6'];
const pins = ['#d13550', '#168bb7', '#efaa13', '#489760', '#bf5889'];

export function noteTilt(id: string) {
  return Math.round(hashUnit(id, 23) * 60 - 30) / 10;
}

// Only the hash selects colors. Never interpolate user data into the SVG.
export function noteSvg(id: string, index: number, width: number, height: number, colors?: WallColors) {
  const paper = colors?.card_color ?? papers[Math.floor(hashUnit(id, 7) * papers.length)];
  const pin = colors?.accent_color ?? pins[Math.floor(hashUnit(id, 13) * pins.length)];
  const lines = paper === '#fbfaf5' || paper === '#fff1b6'
    ? '<path d="M8 44h284M8 65h284M8 86h284M8 107h284M8 128h284M8 149h284M8 170h284M8 191h284M8 212h258" stroke="#818da3" opacity=".25"/>' : '';
  const sheet = 'M5 14H294V192Q293 236 229 239H5Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="pinned-note" width="${width}" height="${height}" viewBox="0 0 300 250" preserveAspectRatio="none">
    <defs>
      <linearGradient id="curl${index}" x1="0" y1="0" x2="100%" y2="100%"><stop offset=".45" stop-color="${paper}"/><stop offset=".8" stop-color="#fffdf3"/><stop offset="1" stop-color="#9a7757"/></linearGradient>
      <radialGradient id="pin${index}" cx="30%" cy="22%" r="80%"><stop stop-color="#fff"/><stop offset=".36" stop-color="${pin}"/><stop offset="1" stop-color="#462025"/></radialGradient>
    </defs>
    <path d="M9 20H298V248L9 242Z" fill="#481e0d" opacity=".28"/>
    <path d="${sheet}" transform="translate(3 5)" opacity=".24"/>
    <path d="${sheet}" fill="${paper}"/>${lines}
    <path d="M229 239Q273 235 266 211Q288 216 294 192Q293 236 229 239" fill="url(#curl${index})"/>
    <ellipse cx="157" cy="26" rx="12" ry="7" fill="#48230c" opacity=".24" transform="rotate(28 157 26)"/>
    <circle cx="151" cy="21" r="9" fill="url(#pin${index})"/>
    <path d="M140 13L145 23H157L154 10Z" fill="${pin}"/>
    <circle cx="147" cy="11" r="9" fill="url(#pin${index})"/>
  </svg>`;
}

export function noteBackground(id: string) {
  return background(noteSvg(id, 0, 300, 250));
}
