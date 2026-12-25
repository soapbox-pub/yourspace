import type { ReactNode } from 'react';

import type { El, Props } from '../doc';

export type FieldKind =
  | 'text' | 'area' | 'color' | 'select' | 'range' | 'toggle' | 'image' | 'audio'
  | 'people' | 'pairs' | 'font' | 'link' | 'art' | 'sticker';

export interface Field {
  k: string;
  label: string;
  kind: FieldKind;
  options?: readonly (readonly [value: string, label: string])[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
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
  shelf: 'social' | 'basics' | 'fun' | 'hidden';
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
  { k: 'skin', label: 'Box style', kind: 'select', options: LOOKS, style: true },
  { k: 'cPanel', label: 'Box color', kind: 'color', style: true },
  { k: 'cText', label: 'Text color', kind: 'color', style: true },
  { k: 'cHead', label: 'Title bar', kind: 'color', style: true },
  { k: 'cHeadText', label: 'Title text', kind: 'color', style: true },
  { k: 'cBorder', label: 'Border', kind: 'color', style: true },
  { k: 'fs', label: 'Text size', kind: 'range', min: 10, max: 24, step: 1, style: true },
  { k: 'noHead', label: 'Hide title bar', kind: 'toggle', style: true },
];
