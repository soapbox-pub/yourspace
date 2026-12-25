import { BASICS } from './basics';
import { DOING } from './doing';
import { FRAMES } from './frames';
import { SOCIAL } from './social';
import { BOX_FIELDS, EFFECT_FIELDS, PHOTO_FIELDS, type Field, type WidgetDef } from './types';

const isRing = (def: WidgetDef) => def.type === 'webring';

/** In the order the Add panel shows them. */
export const WIDGETS: WidgetDef[] = [...SOCIAL.filter((def) => !isRing(def)), ...BASICS, ...FRAMES, ...DOING, ...SOCIAL.filter(isRing)];

const byType = new Map(WIDGETS.map((def) => [def.type, def]));

/** The widget behind an element, or undefined for one this version doesn't know. */
export const widget = (type: string): WidgetDef | undefined => byType.get(type);

const PICTURES = new Set(['image', 'gif', 'sticker', 'slides', 'video', 'drawing']);

export const fieldsOf = (def: WidgetDef): Field[] => [
  ...def.fields,
  ...(def.boxed ? BOX_FIELDS : []),
  ...(PICTURES.has(def.type) ? PHOTO_FIELDS : []),
  ...EFFECT_FIELDS,
];
