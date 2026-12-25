import type { Background } from './doc';

/**
 * Tiled backgrounds, drawn from two colours: the page's own and one more.
 *
 * Each is a small SVG tile, so it stays sharp, takes any colour, and costs the
 * page nothing to load. Colours are checked hex values before they get here.
 */

interface Tile {
  id: string;
  label: string;
  w: number;
  h: number;
  /** The tile's markup, in the second colour. The first is painted under it. */
  art: (c: string) => string;
}

const heart = 'M0 5 C0 1 -5 -1 -7 2 C-9 5 -6 8 0 13 C6 8 9 5 7 2 C5 -1 0 1 0 5Z';
const star = '0,-9 2.6,-2.8 9,-2.6 4,1.5 5.7,8 0,4.2 -5.7,8 -4,1.5 -9,-2.6 -2.6,-2.8';

const at = (x: number, y: number, r: number, s: number, inner: string) =>
  `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${inner}</g>`;

export const TILES: Tile[] = [
  { id: 'checker', label: 'Checkers', w: 40, h: 40, art: (c) => `<path fill="${c}" d="M0 0h20v20H0zM20 20h20v20H20z"/>` },
  { id: 'stripes', label: 'Stripes', w: 28, h: 28, art: (c) => `<path stroke="${c}" stroke-width="10" d="M-7 7 7 -7M0 28 28 0M21 35 35 21"/>` },
  { id: 'dots', label: 'Polka dots', w: 32, h: 32, art: (c) => `<g fill="${c}"><circle cx="8" cy="8" r="4"/><circle cx="24" cy="24" r="4"/></g>` },
  { id: 'grid', label: 'Graph paper', w: 24, h: 24, art: (c) => `<path stroke="${c}" stroke-width="1.5" fill="none" d="M0 0H24M0 0V24"/>` },
  {
    id: 'stars', label: 'Stars', w: 80, h: 80,
    art: (c) => `<g fill="${c}">${[[18, 20, 8, 1.1], [58, 16, -14, 0.7], [40, 54, 20, 0.8], [70, 62, 0, 1.1], [12, 66, -20, 0.6]].map(([x, y, r, s]) => at(x, y, r, s, `<polygon points="${star}"/>`)).join('')}</g>`,
  },
  {
    id: 'hearts', label: 'Hearts', w: 72, h: 72,
    art: (c) => `<g fill="${c}">${[[16, 12, -14, 1], [52, 10, 12, 0.7], [36, 42, 6, 1.2], [64, 46, -18, 0.8], [8, 50, 16, 0.7]].map(([x, y, r, s]) => at(x, y, r, s, `<path d="${heart}"/>`)).join('')}</g>`,
  },
  {
    id: 'night', label: 'Night sky', w: 160, h: 160,
    art: (c) => `<g fill="${c}">${[[12, 20, 1.2], [44, 62, 0.8], [90, 14, 1], [130, 40, 1.6], [70, 96, 1.3], [20, 118, 0.9], [110, 122, 0.8], [148, 98, 1.1], [58, 144, 1], [98, 70, 0.7], [34, 36, 0.6], [140, 150, 0.8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}<path opacity=".9" d="M118 78q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8ZM30 82q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6Z"/></g>`,
  },
  {
    id: 'zebra', label: 'Zebra', w: 120, h: 90,
    art: (c) => `<g fill="${c}"><path d="M0 8Q30 0 52 14T120 10V20Q86 30 58 24T0 20Z"/><path d="M0 36Q22 30 44 42T84 44Q100 36 120 38V46Q98 48 88 54T40 52Q20 42 0 48Z"/><path d="M0 64Q34 58 60 70T120 66V78Q92 86 62 80T0 76Z"/><path d="M20 26Q34 22 44 32 32 36 20 26ZM74 28Q92 24 106 30 90 36 74 28ZM10 54Q24 50 34 60 20 64 10 54ZM66 58Q84 52 100 58 84 66 66 58Z"/></g>`,
  },
  {
    id: 'leopard', label: 'Leopard', w: 96, h: 96,
    art: (c) => `<g fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round">${[[20, 20, 0], [62, 14, 60], [82, 46, 130], [44, 48, 200], [14, 66, 300], [64, 80, 20]].map(([x, y, r]) => at(x, y, r, 0.9, '<path d="M-9 3Q-10 -8 0 -10M7 -6Q12 2 5 8"/><path stroke-width="4" d="M-3 10L-1 10"/>')).join('')}</g>`,
  },
  { id: 'plaid', label: 'Plaid', w: 64, h: 64, art: (c) => `<g fill="${c}"><path opacity=".35" d="M8 0h20v64H8zM0 8h64v20H0z"/><path opacity=".6" d="M44 0h4v64h-4zM0 44h64v4H0z"/></g>` },
  { id: 'gingham', label: 'Gingham', w: 32, h: 32, art: (c) => `<g fill="${c}" opacity=".45"><path d="M0 0h16v32H0z"/><path d="M0 0h32v16H0z"/></g>` },
  {
    id: 'clouds', label: 'Clouds', w: 200, h: 130,
    art: (c) => `<g fill="${c}">${[[50, 40, 1], [148, 92, 0.8], [150, 20, 0.45], [20, 108, 0.5]].map(([x, y, s]) => at(x, y, 0, s, '<circle cx="-22" cy="4" r="14"/><circle cx="-4" cy="-6" r="19"/><circle cx="18" cy="2" r="15"/><rect x="-34" y="4" width="66" height="14" rx="7"/>')).join('')}</g>`,
  },
  {
    id: 'skulls', label: 'Skulls', w: 90, h: 90,
    art: (c) => `<g fill="${c}">${[[24, 24, -10], [68, 66, 12]].map(([x, y, r]) => at(x, y, r, 1, '<path fill-rule="evenodd" d="M0 -14C-10 -14 -14 -7 -14 0 -14 5 -11 8 -7 10V15H7V10C11 8 14 5 14 0 14 -7 10 -14 0 -14ZM-6 -4A3.4 4 0 1 0 -6 4 3.4 4 0 1 0 -6 -4ZM6 -4A3.4 4 0 1 0 6 4 3.4 4 0 1 0 6 -4Z"/>')).join('')}${at(68, 20, 20, 0.8, `<path d="${heart}"/>`)}${at(22, 68, -16, 0.8, `<polygon points="${star}"/>`)}</g>`,
  },
  {
    id: 'flowers', label: 'Flowers', w: 90, h: 90,
    art: (c) => [[22, 24, 1], [66, 64, 1.15], [68, 18, 0.55], [18, 72, 0.6]].map(([x, y, s]) => at(x, y, 0, s, `<g fill="${c}">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="-8" rx="5.5" ry="8" transform="rotate(${a})"/>`).join('')}</g><circle r="4" fill="#ffffff" opacity=".7"/>`)).join(''),
  },
  { id: 'argyle', label: 'Argyle', w: 60, h: 90, art: (c) => `<path fill="${c}" opacity=".55" d="M30 0 60 45 30 90 0 45Z"/><path stroke="${c}" stroke-width="1.5" stroke-dasharray="5 4" fill="none" d="M0 0 60 90M60 0 0 90"/>` },
  { id: 'scanlines', label: 'Scanlines', w: 8, h: 6, art: (c) => `<path fill="${c}" opacity=".5" d="M0 0h8v2H0z"/>` },
  {
    id: 'waves', label: 'Waves', w: 80, h: 24,
    art: (c) => `<path fill="none" stroke="${c}" stroke-width="4" d="M0 12Q20 -4 40 12T80 12"/>`,
  },
  {
    id: 'notebook', label: 'Notebook', w: 400, h: 30,
    art: (c) => `<path stroke="${c}" stroke-width="1.5" d="M0 29.5H400"/>`,
  },
];

export function patternImage(id: string, ink: string): { image: string; w: number; h: number } | null {
  const tile = TILES.find((item) => item.id === id);
  if (!tile) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile.w}" height="${tile.h}" viewBox="0 0 ${tile.w} ${tile.h}">${tile.art(ink)}</svg>`;
  return { image: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, w: tile.w, h: tile.h };
}

/** CSS for a page background. `src` is the picture's address, already resolved. */
export function backgroundStyle(bg: Background, src?: string, zoom = 1): React.CSSProperties {
  const layers: string[] = [];
  const sizes: string[] = [];
  const repeats: string[] = [];
  const pattern = patternImage(bg.pattern, bg.color2);
  if (pattern) {
    layers.push(pattern.image);
    sizes.push(`${pattern.w * bg.scale * zoom}px ${pattern.h * bg.scale * zoom}px`);
    repeats.push('repeat');
  }
  if (src) {
    layers.push(`url("${src.replace(/["\\\n]/g, encodeURIComponent)}")`);
    sizes.push(bg.fit === 'cover' ? 'cover' : `${Math.round(200 * bg.scale * zoom)}px`);
    repeats.push(bg.fit === 'cover' ? 'no-repeat' : 'repeat');
  }
  if (bg.fade && !src) {
    layers.push('linear-gradient(180deg, ' + bg.color + ', ' + bg.fade + ')');
    sizes.push('100% 100%');
    repeats.push('no-repeat');
  }
  return {
    backgroundColor: bg.color,
    backgroundImage: layers.join(', ') || undefined,
    backgroundSize: sizes.join(', ') || undefined,
    backgroundRepeat: repeats.join(', ') || undefined,
    backgroundPosition: 'center top',
  };
}
