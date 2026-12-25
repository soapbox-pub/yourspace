import type { ReactNode } from 'react';

import type { El, Props } from '../doc';

export type FieldKind =
  | 'text' | 'area' | 'color' | 'select' | 'range' | 'toggle' | 'image' | 'audio'
  | 'people' | 'pairs' | 'lines' | 'font' | 'link' | 'art' | 'sticker' | 'code' | 'images' | 'pages' | 'date' | 'look' | 'filter';

export interface Field {
  k: string;
  label: string;
  kind: FieldKind;
  options?: readonly (readonly [value: string, label: string])[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  /** A sentence of help under the control. */
  note?: string;
  /** Column names, for `pairs`. */
  columns?: readonly [string, string];
  /** Only offered when this holds. */
  when?: (p: Props) => boolean;
  /** Filed under Style instead of Content. */
  style?: boolean;
}

export interface WidgetDef {
  type: string;
  label: string;
  /** One line for the Add panel. */
  hint: string;
  shelf: 'social' | 'basics' | 'media' | 'interact' | 'decor' | 'hidden';
  /** Size when added to the computer layout. */
  size: [w: number, h: number];
  p: Props;
  fields: Field[];
  /** Has a themed box around it, which adds the box controls. */
  boxed?: boolean;
  /** Corner drags keep the shape. */
  ratio?: boolean;
  /** Smallest useful size. */
  min?: [number, number];
  render: (el: El) => ReactNode;
}

export const LOOKS = [
  ['theme', 'Match the theme'], ['classic', 'Classic'], ['window', 'Desktop window'], ['sticker', 'Sticker'],
  ['glass', 'Glass'], ['aqua', 'Glossy'], ['paper', 'Taped paper'], ['dashed', 'Dashed'], ['lace', 'Lace'],
  ['terminal', 'Terminal'], ['pixel', 'Pixel'], ['plain', 'Plain'],
] as const;

export const BOX_FIELDS: Field[] = [
  { k: 'skin', label: 'Box style', kind: 'look', style: true },
  { k: 'cPanel', label: 'Box color', kind: 'color', style: true },
  { k: 'cText', label: 'Text color', kind: 'color', style: true },
  { k: 'cHead', label: 'Title bar', kind: 'color', style: true },
  { k: 'cHeadText', label: 'Title text', kind: 'color', style: true },
  { k: 'cBorder', label: 'Border', kind: 'color', style: true },
  { k: 'fs', label: 'Text size', kind: 'range', min: 10, max: 24, step: 1, style: true },
  { k: 'noHead', label: 'Hide title bar', kind: 'toggle', style: true },
];

/** Effects any element can have. */
export const EFFECT_FIELDS: Field[] = [
  { k: 'xsh', label: 'Shadow', kind: 'select', options: [['', 'None'], ['soft', 'Soft'], ['hard', 'Hard'], ['glow', 'Glow'], ['outline', 'Outline']], style: true },
  { k: 'xsc', label: 'Shadow color', kind: 'color', style: true, when: (p) => !!p.xsh },
  { k: 'xm', label: 'Blend with what’s behind', kind: 'select', options: [['', 'Normal'], ['multiply', 'Darken'], ['screen', 'Lighten'], ['overlay', 'Overlay'], ['hard-light', 'Hard light'], ['difference', 'Invert'], ['luminosity', 'Colorless']], style: true },
  { k: 'xx', label: 'Flip sideways', kind: 'toggle', style: true },
  { k: 'xy', label: 'Flip upside down', kind: 'toggle', style: true },
];

/** More for anything made of a picture. */
export const PHOTO_FIELDS: Field[] = [
  { k: 'xf', label: 'Filter', kind: 'filter', style: true },
  { k: 'xb', label: 'Brightness', kind: 'range', min: 20, max: 200, step: 5, style: true },
  { k: 'xc', label: 'Contrast', kind: 'range', min: 20, max: 250, step: 5, style: true },
  { k: 'xs', label: 'Color', kind: 'range', min: 0, max: 300, step: 5, style: true },
  { k: 'xh', label: 'Hue', kind: 'range', min: -180, max: 180, step: 5, style: true },
  { k: 'xu', label: 'Blur', kind: 'range', min: 0, max: 20, step: 1, style: true },
];
