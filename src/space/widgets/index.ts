import { BASICS } from './basics';
import { SOCIAL } from './social';
import { BOX_FIELDS, type Field, type WidgetDef } from './types';

export const WIDGETS: WidgetDef[] = [...SOCIAL, ...BASICS];

const byType = new Map(WIDGETS.map((def) => [def.type, def]));

/** The widget behind an element, or undefined for one this version doesn't know. */
export const widget = (type: string): WidgetDef | undefined => byType.get(type);

export const fieldsOf = (def: WidgetDef): Field[] => (def.boxed ? [...def.fields, ...BOX_FIELDS] : def.fields);
