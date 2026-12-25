/**
 * The YourSpace document: one JSON file that describes a whole site.
 *
 * Every element is on the page twice, once per layout: `d` is its box on the
 * computer layout (960px wide) and `m` its box on the phone layout (390px).
 * What it says and how it is styled is shared between the two, so editing text
 * on a phone edits it everywhere, and dragging on a phone moves nothing on the
 * computer.
 *
 * `page.auto` names the layout nobody has touched yet. That one is worked out
 * from the other after every change (`layout.ts`), until the first drag in it.
 *
 * A document can be written by anybody, so nothing here trusts its input:
 * `parseDoc` rebuilds it field by field, and URLs, colours and font names are
 * checked again where they are used.
 */

export const WIDTH = { d: 960, m: 390 } as const;
export type Device = keyof typeof WIDTH;

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Rotation in degrees. */
  r?: number;
  /** Text size multiplier on this layout. */
  s?: number;
  /** Left out of this layout. */
  hide?: boolean;
}

export type PropValue = string | number | boolean | null | PropValue[] | { [key: string]: PropValue };
export type Props = Record<string, PropValue>;

export interface El {
  id: string;
  type: string;
  p: Props;
  d: Frame;
  m: Frame;
  lock?: boolean;
  /** Movement: one of `MOTIONS`. */
  fx?: string;
  /** Opacity, 0 to 1. */
  op?: number;
  /** Elements with the same group id are picked and moved together. */
  g?: string;
}

export interface Page {
  id: string;
  /** Path of the page. Empty for the home page. */
  slug: string;
  title: string;
  els: El[];
  auto: Device | null;
  /** Left out of the page menu. Pop-ups and tabs are usually hidden. */
  hidden?: boolean;
}

export interface ThemeColors {
  bg: string;
  text: string;
  panel: string;
  panelText: string;
  head: string;
  headText: string;
  accent: string;
  accent2: string;
  link: string;
  border: string;
}

export interface Theme {
  id: string;
  name: string;
  c: ThemeColors;
  /** Font families. */
  body: string;
  title: string;
  /** Look of the boxes around widgets: one of `PANELS`. */
  panel: string;
  radius: number;
}

export interface Background {
  color: string;
  /** The colour it fades to, or ''. */
  fade?: string;
  color2: string;
  pattern: string;
  /** Pattern tile size multiplier. */
  scale: number;
  image: string;
  fit: 'cover' | 'tile';
  fixed: boolean;
}

export interface SpaceDoc {
  v: 1;
  title: string;
  description: string;
  owner?: string;
  updated: number;
  theme: Theme;
  bg: Background;
  /** Falling things: one of `WEATHERS`. */
  weather: string;
  /** Cursor preset id, or '' for the ordinary one. */
  cursor: string;
  trail: boolean;
  /** False when the author doesn't want others starting from this page. */
  copy?: boolean;
  /** Whose page this layout started from. */
  credit?: string;
  pages: Page[];
}

export const MOTIONS = ['none', 'float', 'wiggle', 'pulse', 'spin', 'bounce', 'swing', 'blink'] as const;
export const WEATHERS = ['none', 'snow', 'hearts', 'stars', 'petals', 'bubbles', 'bats', 'confetti'] as const;
export const PANELS = [
  'classic', 'window', 'sticker', 'glass', 'aqua', 'paper', 'dashed', 'lace', 'terminal', 'pixel', 'plain',
] as const;
export const COLOR_KEYS = [
  'bg', 'text', 'panel', 'panelText', 'head', 'headText', 'accent', 'accent2', 'link', 'border',
] as const;

const MAX_ELS = 400;
const MAX_PAGES = 30;

let counter = 0;
export function uid(): string {
  counter = (counter + 1) % 1296;
  const random = Math.floor(Math.random() * 46656).toString(36).padStart(3, '0');
  return Date.now().toString(36).slice(-6) + random + counter.toString(36);
}

export const slugify = (value: string): string =>
  value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/* ---- reading untrusted input ---- */

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Raw) : {});
export const str = (v: unknown, fallback = '', max = 20000): string => (typeof v === 'string' ? v.slice(0, max) : fallback);
export const num = (v: unknown, fallback: number, min = -20000, max = 60000): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const HEX_KEY = /^[0-9a-f]{64}$/;
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);
const hex = (v: unknown, fallback: string) => (isHex(v) ? v : fallback);

/** Font names go into CSS, so only characters that can't leave a quoted string. */
export const cleanFont = (v: unknown, fallback: string): string => {
  const name = str(v, '', 60).replace(/[^\p{L}\p{N} _-]/gu, '').trim();
  return name || fallback;
};

function prop(v: unknown, depth = 0): PropValue {
  if (typeof v === 'string') return v.slice(0, 20000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v;
  if (depth > 3 || v === null || typeof v !== 'object') return null;
  if (Array.isArray(v)) return v.slice(0, 200).map((item) => prop(item, depth + 1));
  return Object.fromEntries(Object.entries(v).slice(0, 60).map(([key, item]) => [key, prop(item, depth + 1)]));
}

function frame(v: unknown, device: Device): Frame {
  const raw = obj(v);
  const out: Frame = {
    x: num(raw.x, 0, -2000, 3000),
    y: num(raw.y, 0, -2000, 60000),
    w: num(raw.w, WIDTH[device] / 2, 8, 3000),
    h: num(raw.h, 100, 4, 20000),
  };
  const r = num(raw.r, 0, -360, 360);
  const s = num(raw.s, 1, 0.1, 8);
  if (r) out.r = r;
  if (s !== 1) out.s = s;
  if (raw.hide === true) out.hide = true;
  return out;
}

export function parseTheme(v: unknown, fallback: Theme): Theme {
  const raw = obj(v);
  const c = obj(raw.c);
  return {
    id: str(raw.id, 'custom', 40),
    name: str(raw.name, 'Custom', 60),
    c: Object.fromEntries(COLOR_KEYS.map((key) => [key, hex(c[key], fallback.c[key])])) as unknown as ThemeColors,
    body: cleanFont(raw.body, fallback.body),
    title: cleanFont(raw.title, fallback.title),
    panel: (PANELS as readonly string[]).includes(str(raw.panel)) ? str(raw.panel) : fallback.panel,
    radius: num(raw.radius, fallback.radius, 0, 40),
  };
}

/** Rebuilds a document from parsed JSON, or throws when it isn't one. */
export function parseDoc(input: unknown, fallbackTheme: Theme): SpaceDoc {
  const raw = obj(input);
  if (raw.v !== 1 || !Array.isArray(raw.pages)) throw new Error('That file isn’t a YourSpace page.');
  const theme = parseTheme(raw.theme, fallbackTheme);
  const bg = obj(raw.bg);
  const ids = new Set<string>();
  const slugs = new Set<string>();

  const pages = raw.pages.slice(0, MAX_PAGES).map((value, index): Page => {
    const page = obj(value);
    const spare = 'page-' + String(index + 1);
    let slug = index === 0 ? '' : slugify(str(page.slug, spare)) || spare;
    while (slugs.has(slug)) slug += '-2';
    slugs.add(slug);
    return {
      id: str(page.id, uid(), 40),
      slug,
      title: str(page.title, index ? 'Untitled' : 'Home', 80),
      ...(page.hidden === true && index > 0 ? { hidden: true } : {}),
      auto: page.auto === 'm' || page.auto === 'd' ? page.auto : null,
      els: (Array.isArray(page.els) ? page.els : []).slice(0, MAX_ELS).flatMap((item): El[] => {
        const el = obj(item);
        const type = str(el.type, '', 30);
        if (!type) return [];
        let id = str(el.id, uid(), 40);
        if (ids.has(id)) id = uid();
        ids.add(id);
        const out: El = { id, type, p: prop(obj(el.p)) as Props, d: frame(el.d, 'd'), m: frame(el.m, 'm') };
        if (el.lock === true) out.lock = true;
        if ((MOTIONS as readonly string[]).includes(str(el.fx)) && el.fx !== 'none') out.fx = str(el.fx);
        const op = num(el.op, 1, 0.05, 1);
        if (op < 1) out.op = op;
        if (el.g) out.g = str(el.g, '', 40);
        return [out];
      }),
    };
  });
  if (!pages.length) throw new Error('That YourSpace page is empty.');

  return {
    v: 1,
    title: str(raw.title, 'My space', 120),
    description: str(raw.description, '', 400),
    owner: HEX_KEY.test(str(raw.owner)) ? str(raw.owner) : undefined,
    updated: num(raw.updated, 0, 0, 1e11),
    theme,
    bg: {
      color: hex(bg.color, theme.c.bg),
      ...(isHex(bg.fade) ? { fade: bg.fade } : {}),
      color2: hex(bg.color2, theme.c.accent),
      pattern: str(bg.pattern, 'none', 30),
      scale: num(bg.scale, 1, 0.3, 4),
      image: str(bg.image, '', 2000),
      fit: bg.fit === 'tile' ? 'tile' : 'cover',
      fixed: bg.fixed !== false,
    },
    weather: (WEATHERS as readonly string[]).includes(str(raw.weather)) ? str(raw.weather) : 'none',
    cursor: str(raw.cursor, '', 30),
    trail: raw.trail === true,
    ...(raw.copy === false ? { copy: false } : {}),
    ...(HEX_KEY.test(str(raw.credit)) ? { credit: str(raw.credit) } : {}),
    pages,
  };
}

/** A colour from a document: a hex value, or `@name` for one of the theme's. */
export function color(value: unknown, theme: Theme, fallback = ''): string {
  if (isHex(value)) return value;
  if (typeof value === 'string' && value[0] === '@') {
    const key = value.slice(1) as keyof ThemeColors;
    if (COLOR_KEYS.includes(key)) return theme.c[key];
  }
  return fallback;
}

export function pageHeight(page: Page, device: Device): number {
  const bottom = page.els.reduce((max, el) => (el[device].hide ? max : Math.max(max, el[device].y + el[device].h)), 0);
  return Math.max(device === 'd' ? 600 : 640, Math.round(bottom + (device === 'd' ? 60 : 40)));
}
