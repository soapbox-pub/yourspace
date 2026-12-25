import type { CSSProperties } from 'react';

import { color, num, str, type El, type Theme } from './doc';

/** Ready-made photo filters. */
export const FILTERS: [id: string, label: string, css: string][] = [
  ['', 'None', ''],
  ['bw', 'Black and white', 'grayscale(1) contrast(1.1)'],
  ['sepia', 'Old photo', 'sepia(0.8) contrast(0.95)'],
  ['flash', 'Party flash', 'brightness(1.18) contrast(1.35) saturate(1.3)'],
  ['emo', 'Emo', 'grayscale(0.6) contrast(1.5) brightness(0.9)'],
  ['dreamy', 'Dreamy', 'brightness(1.12) saturate(1.25) blur(0.6px)'],
  ['cold', 'Cold', 'hue-rotate(-18deg) saturate(0.85) brightness(1.05)'],
  ['warm', 'Warm', 'sepia(0.3) saturate(1.45)'],
  ['acid', 'Acid', 'hue-rotate(90deg) saturate(2.2)'],
  ['negative', 'Negative', 'invert(1)'],
];

export const BLENDS = ['multiply', 'screen', 'overlay', 'difference', 'hard-light', 'luminosity'] as const;

/** Looks set with the `x…` properties, or null when an element has none. */
export function effectStyle(el: El, theme: Theme): CSSProperties | null {
  const { p } = el;
  const filters: string[] = [];
  const preset = FILTERS.find(([id]) => id && id === p.xf);
  if (preset) filters.push(preset[2]);
  for (const [key, fn] of [['xb', 'brightness'], ['xc', 'contrast'], ['xs', 'saturate']] as const) {
    const value = num(p[key], 100, 0, 300);
    if (value !== 100) filters.push(fn + '(' + value / 100 + ')');
  }
  if (num(p.xh, 0, -180, 180)) filters.push('hue-rotate(' + num(p.xh, 0, -180, 180) + 'deg)');
  if (num(p.xu, 0, 0, 40)) filters.push('blur(' + num(p.xu, 0, 0, 40) + 'px)');

  const shadow = color(p.xsc, theme, p.xsh === 'glow' ? theme.c.accent : p.xsh === 'outline' ? '#ffffff' : '#000000');
  switch (p.xsh) {
    case 'soft': filters.push('drop-shadow(0 6px 10px ' + shadow + '80)'); break;
    case 'hard': filters.push('drop-shadow(5px 5px 0 ' + shadow + ')'); break;
    case 'glow': filters.push('drop-shadow(0 0 5px ' + shadow + ') drop-shadow(0 0 14px ' + shadow + ')'); break;
    case 'outline': filters.push(['2px 0', '-2px 0', '0 2px', '0 -2px'].map((at) => 'drop-shadow(' + at + ' 0 ' + shadow + ')').join(' ')); break;
  }

  const flip = (p.xx === true ? 'scaleX(-1) ' : '') + (p.xy === true ? 'scaleY(-1)' : '');
  const blend = (BLENDS as readonly string[]).includes(str(p.xm)) ? (str(p.xm) as CSSProperties['mixBlendMode']) : undefined;
  if (!filters.length && !flip && !blend) return null;
  return { filter: filters.join(' ') || undefined, transform: flip || undefined, mixBlendMode: blend };
}
