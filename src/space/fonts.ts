import { cleanFont } from './doc';

/**
 * Fonts, fetched when a page asks for one.
 *
 * Every Google font is on the Fontsource CDN under a predictable name, so the
 * document only has to say "Pacifico". Files are fetched as data and handed to
 * the browser with the FontFace API. A handful of names are the old system
 * fonts, which need no download.
 */

const SYSTEM: Record<string, string> = {
  Verdana: 'Verdana, "DejaVu Sans", Geneva, sans-serif',
  Tahoma: 'Tahoma, Verdana, "DejaVu Sans", Geneva, sans-serif',
  Arial: 'Arial, "Liberation Sans", Helvetica, sans-serif',
  Georgia: 'Georgia, "DejaVu Serif", serif',
  'Times New Roman': '"Times New Roman", "Liberation Serif", Times, serif',
  'Courier New': '"Courier New", "Liberation Mono", Courier, monospace',
};

export interface FontPick {
  name: string;
  group: string;
}

export const FONT_PICKS: FontPick[] = [
  ...['Verdana', 'Tahoma', 'Arial', 'Georgia', 'Times New Roman', 'Courier New'].map((name) => ({ name, group: 'Old web' })),
  ...['Comic Neue', 'VT323', 'Press Start 2P', 'Pixelify Sans', 'Silkscreen', 'Special Elite', 'Orbitron', 'Audiowide'].map((name) => ({ name, group: 'Computer lab' })),
  ...['Anton', 'Bangers', 'Bungee', 'Rubik Bubbles', 'Titan One', 'Righteous', 'Monoton', 'Shrikhand', 'Lobster', 'Chango'].map((name) => ({ name, group: 'Loud' })),
  ...['Creepster', 'Nosifer', 'UnifrakturCook', 'Pirata One', 'Rubik Glitch', 'Rock Salt', 'Metal Mania', 'New Rocker'].map((name) => ({ name, group: 'Goth and punk' })),
  ...['Pacifico', 'Permanent Marker', 'Caveat', 'Gochi Hand', 'Gaegu', 'Great Vibes', 'Mystery Quest', 'Emilys Candy', 'Love Ya Like A Sister'].map((name) => ({ name, group: 'Handwriting' })),
  ...['Fira Sans', 'Fira Sans Condensed', 'Fredoka', 'Nunito', 'Space Mono', 'Cinzel', 'IM Fell English', 'Playfair Display'].map((name) => ({ name, group: 'Clean' })),
];

export function fontStack(name: string): string {
  const clean = cleanFont(name, 'Verdana');
  return SYSTEM[clean] ?? '"' + clean + '", "Trebuchet MS", sans-serif';
}

const asked = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

/** Calls back after a font arrives, for anything that measured text without it. */
export function onFontLoad(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function fetchFace(name: string, slug: string, weight: number): Promise<boolean> {
  const response = await fetch('https://cdn.jsdelivr.net/fontsource/fonts/' + slug + '@latest/latin-' + weight + '-normal.woff2');
  if (!response.ok) return false;
  const face = new FontFace(name, await response.arrayBuffer(), { weight: String(weight) });
  await face.load();
  document.fonts.add(face);
  return true;
}

export function loadFont(value: string): Promise<void> {
  const name = cleanFont(value, 'Verdana');
  if (SYSTEM[name] || typeof FontFace === 'undefined') return Promise.resolve();
  let pending = asked.get(name);
  if (!pending) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    pending = Promise.allSettled([fetchFace(name, slug, 400), fetchFace(name, slug, 700)]).then((results) => {
      const loaded = results.some((result) => result.status === 'fulfilled' && result.value);
      // Offline or a blip: let the next page ask again.
      if (!loaded && results.some((result) => result.status === 'rejected')) asked.delete(name);
      if (loaded) listeners.forEach((listener) => listener());
    });
    asked.set(name, pending);
  }
  return pending;
}
