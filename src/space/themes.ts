import type { NostrEvent } from '@nostrify/nostrify';

import { sanitizeUrl } from '@/lib/urlTemplate';

import { contrast, inkOn, shade } from './color';
import { cleanFont, isHex, num, parseTheme, str, WEATHERS, type Background, type Theme, type ThemeColors } from './doc';

/**
 * Themes: colours, two fonts, a style of box and a background.
 *
 * Elements name theme colours (`@accent`) instead of holding their own, so
 * switching theme repaints a whole site without moving anything.
 */

export interface ThemePreset {
  theme: Theme;
  bg: Background;
  weather?: string;
  cursor?: string;
  trail?: boolean;
}

const COLORS = ['bg', 'text', 'panel', 'panelText', 'head', 'headText', 'accent', 'accent2', 'link', 'border'] as const;

function make(
  id: string, name: string, colors: string, title: string, body: string, panel: string, radius: number,
  bg: Partial<Background>, extra: Omit<ThemePreset, 'theme' | 'bg'> = {},
): ThemePreset {
  const values = colors.split(' ').map((value) => '#' + value);
  const c = Object.fromEntries(COLORS.map((key, i) => [key, values[i]])) as unknown as ThemeColors;
  return {
    theme: { id, name, c, title, body, panel, radius },
    bg: { color: c.bg, color2: c.accent, pattern: 'none', scale: 1, image: '', fit: 'cover', fixed: true, ...bg },
    ...extra,
  };
}

//                          bg     text   panel  pText  head   hText  accent accent2 link  border
export const THEMES: ThemePreset[] = [
  make('classic', 'Classic 2005', 'e5e9f2 1b1b1b ffffff 222222 6698cc ffffff ff9933 ffcc99 003399 6698cc', 'Arial', 'Verdana', 'classic', 0, {}),
  make('scene', 'Scene queen', '0a0a0f ffffff 141019 f6eaff ff2d9e ffffff ff2d9e 8fe800 7df0ff ff2d9e', 'Permanent Marker', 'Verdana', 'sticker', 10, { pattern: 'zebra', color2: '#2b0b20', scale: 1.4 }, { weather: 'stars', trail: true }),
  make('boo', 'Boo', '4a1d7a ffffff f2e9ff 33215c b14dff ffffff 8fe800 ff2d9e 7a1fc2 0c1130', 'Fira Sans Condensed', 'Fira Sans', 'sticker', 16, { pattern: 'checker', color2: '#43196f', scale: 0.9 }),
  make('geocities', 'Homestead 1998', '000033 ffff66 000066 ffffff 660099 ffff00 ff00ff 00ffff 66ffff 00ffff', 'Comic Neue', 'Times New Roman', 'classic', 0, { pattern: 'night', color2: '#ffffff' }, { cursor: 'star' }),
  make('desktop', 'Desktop 98', '008080 ffffff c0c0c0 000000 000080 ffffff 000080 ffff00 0000ee 808080', 'Tahoma', 'Tahoma', 'window', 0, {}),
  make('doll', 'Dollhouse', 'ffd9ec 8a2457 fff7fb 7a2350 ff8fc4 ffffff ff5fa8 c9a7ff d6237e ffa8d2', 'Emilys Candy', 'Comic Neue', 'lace', 18, { pattern: 'gingham', color2: '#ffb3d6' }, { weather: 'hearts', cursor: 'heart' }),
  make('garage', 'Garage band', '161412 f1e9dc 221e1a e8dfd0 c1272d ffffff c1272d e8b04a f0a03c 4a4038', 'Rock Salt', 'Special Elite', 'plain', 2, { pattern: 'plaid', color2: '#3a1214', scale: 1.3 }),
  make('scrapbook', 'Scrapbook', 'c79a63 33251a fffdf4 3a2c20 fffdf4 5a3a22 d8573c 3f8f84 1f6f8b e3d6b8', 'Gochi Hand', 'Gaegu', 'paper', 2, { pattern: 'argyle', color2: '#b98a52', scale: 1.5 }),
  make('aqua', 'Y2K aqua', '9fd4f5 0b3a66 eaf7ff 0f3f6b 2d8fe0 ffffff 2d8fe0 7de0c8 0a5fb8 6fb8ea', 'Audiowide', 'Tahoma', 'aqua', 16, { pattern: 'clouds', color2: '#ffffff', scale: 1.3 }, { weather: 'bubbles' }),
  make('forest', 'Pixel forest', '1f3324 eef5d8 f4efd2 2f3d24 4f7a3a fffbe0 e08a3c 8fc26a 2f6b2a 2f4a26', 'Pixelify Sans', 'VT323', 'pixel', 0, { pattern: 'checker', color2: '#233a29', scale: 0.8 }),
  make('terminal', 'Terminal', '050a05 5dff7a 071107 5dff7a 0c2a10 a8ffb8 5dff7a ffb84d b8ff5d 2c8a3c', 'VT323', 'VT323', 'terminal', 0, { pattern: 'scanlines', color2: '#0b1a0c' }),
  make('goth', 'Midnight mass', '0d0b12 d9d2e4 16121f cfc6de 2a1f3d e9defa 9c1f3c 6f5aa8 c98ba0 4b3a66', 'UnifrakturCook', 'IM Fell English', 'glass', 4, { pattern: 'skulls', color2: '#171222', scale: 1.2 }, { weather: 'bats' }),
  make('sunny', 'Lemonade', 'fff3b0 5a3d00 ffffff 4d3b12 ff8a5c ffffff ff6f61 3fb8af c2410c ffc75f', 'Titan One', 'Nunito', 'dashed', 14, { pattern: 'dots', color2: '#ffe27a' }),
  make('winter', 'Snow day', '2b4a78 ffffff f4f9ff 23406b 7fb2e5 0c2340 d64550 ffffff 1f5fae a9cdf0', 'Mystery Quest', 'Nunito', 'glass', 14, { pattern: 'dots', color2: '#34568a', scale: 1.6 }, { weather: 'snow' }),
];

export const DEFAULT_THEME = THEMES[0].theme;

const tag = (event: NostrEvent, name: string, marker: string, at: number) =>
  event.tags.find((item) => item[0] === name && item[at] === marker);

/** Reads somebody's Ditto profile theme (kind 16767) as one of ours. */
export function themeFromDitto(event: NostrEvent): ThemePreset | null {
  const [bg, text, primary] = ['background', 'text', 'primary'].map((role) => tag(event, 'c', role, 2)?.[1]);
  if (!isHex(bg) || !isHex(text) || !isHex(primary)) return null;

  const fields = new Map(
    (event.tags.find(([name]) => name === 'bg') ?? []).slice(1).map((entry): [string, string] => {
      const space = entry.indexOf(' ');
      return [entry.slice(0, space), entry.slice(space + 1)];
    }),
  );
  const image = fields.get('m')?.startsWith('image/') ? fields.get('url') ?? '' : '';
  const body = cleanFont(tag(event, 'f', 'body', 3)?.[1], 'Fira Sans');
  const dark = inkOn(bg) === '#ffffff';
  const panel = shade(bg, dark ? 0.1 : 0.5);
  const name = event.tags.find(([key]) => key === 'title')?.[1];

  return {
    theme: {
      id: 'ditto',
      name: name?.slice(0, 60) || 'Your Ditto theme',
      c: {
        bg, text, panel, panelText: contrast(text, panel) > 4 ? text : inkOn(panel),
        head: primary, headText: inkOn(primary), accent: primary, accent2: shade(primary, dark ? 0.35 : -0.25),
        link: contrast(primary, panel) > 3 ? primary : text, border: primary,
      },
      body,
      title: cleanFont(tag(event, 'f', 'title', 3)?.[1], body),
      panel: 'glass',
      radius: 12,
    },
    bg: {
      color: bg, color2: primary, pattern: 'none', scale: 1, image,
      fit: fields.get('mode') === 'tile' ? 'tile' : 'cover', fixed: true,
    },
  };
}

const EXTRA = 'yourspace';

/** Tags for a kind 36767 theme that Ditto can use, plus everything Ditto has no tag for. */
export function themeTags(name: string, preset: ThemePreset): string[][] {
  const { theme, bg } = preset;
  const file = (font: string) => 'https://cdn.jsdelivr.net/fontsource/fonts/' + font.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '@latest/latin-400-normal.woff2';
  const image = sanitizeUrl(bg.image);
  const type = /\.(png|webp|gif|avif|jpe?g)$/i.exec(image ?? '')?.[1].toLowerCase().replace('jpg', 'jpeg');
  return [
    ['c', theme.c.bg.slice(0, 7).toLowerCase(), 'background'], ['c', theme.c.text.slice(0, 7).toLowerCase(), 'text'], ['c', theme.c.accent.slice(0, 7).toLowerCase(), 'primary'],
    ['f', theme.body, file(theme.body), 'body'], ['f', theme.title, file(theme.title), 'title'],
    ...(image && type ? [['bg', 'url ' + image, 'mode ' + bg.fit, 'm image/' + type]] : []),
    ['title', name], ['alt', 'Theme: ' + name],
    [EXTRA, JSON.stringify({ theme: { ...theme, name }, bg: { ...bg, image: image ?? '' }, weather: preset.weather ?? 'none', cursor: preset.cursor ?? '', trail: preset.trail === true })],
  ];
}

/** Reads a kind 36767 theme, ours or Ditto's. */
export function readSharedTheme(event: NostrEvent): ThemePreset | null {
  const plain = themeFromDitto(event);
  if (!plain) return null;
  const id = 'shared-' + event.id.slice(0, 12);
  const extra = event.tags.find(([name]) => name === EXTRA)?.[1];
  if (extra) {
    try {
      const raw = JSON.parse(extra) as { theme?: unknown; bg?: Record<string, unknown>; weather?: unknown; cursor?: unknown; trail?: unknown };
      const theme = { ...parseTheme(raw.theme, plain.theme), id };
      const bg = raw.bg ?? {};
      return {
        theme,
        bg: {
          color: isHex(bg.color) ? bg.color : theme.c.bg, color2: isHex(bg.color2) ? bg.color2 : theme.c.accent, ...(isHex(bg.fade) ? { fade: bg.fade } : {}),
          pattern: str(bg.pattern, 'none', 30), scale: num(bg.scale, 1, 0.3, 4), image: sanitizeUrl(str(bg.image)) ?? '',
          fit: bg.fit === 'tile' ? 'tile' : 'cover', fixed: bg.fixed !== false,
        },
        weather: (WEATHERS as readonly string[]).includes(str(raw.weather)) ? str(raw.weather) : 'none',
        cursor: str(raw.cursor, '', 30), trail: raw.trail === true,
      };
    } catch {
      // Not readable, so fall back to the parts every client shares.
    }
  }
  return { ...plain, theme: { ...plain.theme, id } };
}
