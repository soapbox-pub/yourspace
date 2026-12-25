import type { CSSProperties } from 'react';

import { color, num, str, type El, type Theme } from './doc';
import { fontStack } from './fonts';
import { parseSpans } from './parts';
import { wordArtStyles } from './wordart';

/** `@title` and `@body` follow the theme; anything else is a font name. */
export function fontName(value: unknown, theme: Theme): string {
  const name = str(value, '@body');
  if (name === '@title') return theme.title;
  if (name === '@body' || !name) return theme.body;
  return name;
}

const camel = (key: string) => key.replace(/^-webkit-/, 'Webkit-').replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

export function artStyle(id: unknown): CSSProperties {
  const preset = wordArtStyles.find((item) => item.id === id);
  if (!preset) return {};
  return Object.fromEntries(Object.entries(preset.css).map(([key, value]) => [camel(key), value]));
}

/** How a text element is set, at a layout's text scale. Shared by the page, the editor, and height measuring. */
export function textStyle(el: El, theme: Theme, scale = 1): CSSProperties {
  const { p } = el;
  const size = num(p.z, 16, 4, 400) * scale;
  const fill = color(p.bg, theme);
  return {
    fontFamily: fontStack(fontName(p.f, theme)),
    fontSize: size,
    lineHeight: num(p.lh, size > 30 ? 1.1 : 1.4, 0.6, 3),
    letterSpacing: num(p.ls, 0, -10, 60) ? num(p.ls, 0, -10, 60) * scale + 'px' : undefined,
    fontWeight: p.b === true ? 700 : 400,
    fontStyle: p.i === true ? 'italic' : undefined,
    textDecoration: p.u === true ? 'underline' : undefined,
    textAlign: p.a === 'center' || p.a === 'right' ? p.a : 'left',
    color: color(p.c, theme, theme.c.text),
    backgroundColor: fill || undefined,
    padding: fill ? '0.5em 0.7em' : undefined,
    borderRadius: fill ? theme.radius : undefined,
  };
}

let ruler: HTMLDivElement | null = null;

/** How tall a text element is at a width, by setting it off screen and looking. */
export function measureText(el: El, theme: Theme, width: number, scale: number): number {
  if (typeof document === 'undefined') return el.d.h;
  if (!ruler) {
    ruler = document.createElement('div');
    ruler.className = 'y-text';
    ruler.setAttribute('aria-hidden', 'true');
    document.body.append(ruler);
  }
  const { fontSize, lineHeight, ...rest } = textStyle(el, theme, scale);
  const art = artStyle(el.p.art);
  ruler.removeAttribute('style');
  Object.assign(ruler.style, rest, {
    position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word', boxSizing: 'border-box', width: width + 'px', fontSize: fontSize + 'px', lineHeight: String(lineHeight),
    ...(art.letterSpacing ? { letterSpacing: art.letterSpacing } : {}), ...(art.fontWeight ? { fontWeight: String(art.fontWeight) } : {}),
  });
  ruler.replaceChildren(
    ...parseSpans(str(el.p.t) || ' ').map((span) => {
      const node = document.createElement(span.bold ? 'b' : span.italic ? 'i' : 'span');
      node.textContent = span.text;
      return node;
    }),
  );
  // A trailing line break takes up a line only when something follows it.
  if (str(el.p.t).endsWith('\n')) ruler.append('\u200b');
  return Math.ceil(ruler.getBoundingClientRect().height) || Math.round(num(el.p.z, 16) * scale * 1.4);
}
