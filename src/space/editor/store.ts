import { useSyncExternalStore } from 'react';

import { parseDoc, slugify, uid, WIDTH, type Device, type El, type Frame, type Page, type Props, type SpaceDoc } from '../doc';
import { onFontLoad } from '../fonts';
import { bounds, derive, isDecor, makeRoom, mirror, openSpot, slot, tidy, tidyUp, type Guide } from '../layout';
import { measureText } from '../textStyle';
import { settle } from '../templates';
import { DEFAULT_THEME, type ThemePreset } from '../themes';
import { widget } from '../widgets';

/**
 * The editor's state, and every change that can be made to a document.
 *
 * A change goes through `change`, which keeps history, works out the layout
 * nobody has touched, and saves a draft. Dragging doesn't: while a finger is
 * down the moving frames are in `live`, and only the end of the drag counts.
 */

export interface EditorState {
  doc: SpaceDoc;
  pageId: string;
  device: Device;
  sel: string[];
  /** The text element being typed in. */
  typing: string | null;
  /** Taps add to the selection instead of replacing it. */
  multi: boolean;
  live: ReadonlyMap<string, Frame> | null;
  guides: Guide[];
  canUndo: boolean;
  canRedo: boolean;
  /** Changed since it was last published or loaded. */
  dirty: boolean;
  /** Drawing on the page. */
  drawing: boolean;
}

interface Snapshot {
  doc: SpaceDoc;
  pageId: string;
}

const DRAFT = 'yourspace:draft:v2';
const HISTORY = 100;

export interface Draft {
  doc: SpaceDoc;
  dirty: boolean;
}

export function readDraft(): Draft | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as { doc?: unknown; dirty?: unknown } | null;
    return raw ? { doc: parseDoc(raw.doc, DEFAULT_THEME), dirty: raw.dirty !== false } : null;
  } catch {
    return null;
  }
}

const TEXTUAL = new Set(['t', 'z', 'f', 'b', 'i', 'lh', 'ls', 'bg', 'art']);

export class Editor {
  state: EditorState;
  /** Middle of what's on screen, in canvas pixels. */
  private center: () => { x: number; y: number } = () => ({ x: WIDTH[this.state.device] / 2, y: 200 });
  /** Scrolls an element into view. */
  reveal: (id: string) => void = () => {};

  private listeners = new Set<() => void>();
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private lastKey = '';
  private lastAt = 0;
  private saving = 0;
  private clipboard: El[] = [];
  private stop: () => void;

  constructor(doc: SpaceDoc, device: Device, dirty: boolean) {
    this.state = {
      doc, pageId: doc.pages[0].id, device, sel: [], typing: null, multi: false, live: null, guides: [],
      canUndo: false, canRedo: false, dirty, drawing: false,
    };
    this.state.doc = settle(doc, this.measure);
    // Text measured before its font arrived is the wrong height.
    this.stop = onFontLoad(() => this.remeasure());
  }

  /** The stage says how to find the middle of the screen, and how to scroll to something. */
  attach(center: () => { x: number; y: number }, reveal: (id: string) => void) {
    this.center = center;
    this.reveal = reveal;
  }

  dispose() {
    this.stop();
    this.flush();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  set(patch: Partial<EditorState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  get page(): Page {
    return this.state.doc.pages.find((page) => page.id === this.state.pageId) ?? this.state.doc.pages[0];
  }

  selected(): El[] {
    const { sel } = this.state;
    return this.page.els.filter((el) => sel.includes(el.id));
  }

  measure = (el: El, width: number, scale: number) => measureText(el, this.state.doc.theme, width, scale);

  /* ---- history ---- */

  /** Commits a new document. Changes with the same key in quick succession undo together. */
  change(doc: SpaceDoc, key = '', extra: Partial<EditorState> = {}) {
    if (doc === this.state.doc) {
      if (Object.keys(extra).length) this.set(extra);
      return;
    }
    const now = Date.now();
    if (!key || key !== this.lastKey || now - this.lastAt > 900) {
      this.past = [...this.past.slice(-HISTORY), { doc: this.state.doc, pageId: this.state.pageId }];
    }
    this.lastKey = key;
    this.lastAt = now;
    this.future = [];
    this.set({ doc, dirty: true, canUndo: true, canRedo: false, live: null, guides: [], ...extra });
    this.save();
  }

  private travel(from: Snapshot[], to: Snapshot[]) {
    const snap = from.pop();
    if (!snap) return;
    to.push({ doc: this.state.doc, pageId: this.state.pageId });
    this.lastKey = '';
    const pageId = snap.doc.pages.some((page) => page.id === this.state.pageId) ? this.state.pageId : snap.pageId;
    const ids = new Set(snap.doc.pages.flatMap((page) => page.els.map((el) => el.id)));
    this.set({
      doc: snap.doc, pageId, typing: null, live: null, guides: [], sel: this.state.sel.filter((id) => ids.has(id)),
      canUndo: this.past.length > 0, canRedo: this.future.length > 0, dirty: true,
    });
    this.save();
  }

  undo = () => this.travel(this.past, this.future);
  redo = () => this.travel(this.future, this.past);

  private save() {
    window.clearTimeout(this.saving);
    this.saving = window.setTimeout(this.flush, 500);
  }

  flush = () => {
    window.clearTimeout(this.saving);
    try {
      localStorage.setItem(DRAFT, JSON.stringify({ doc: this.state.doc, dirty: this.state.dirty }));
    } catch {
      // Storage is full or blocked. The page is still open, and still publishable.
    }
  };

  markPublished(doc: SpaceDoc) {
    // Polls got their ids on the way out. History gets them too, or undoing past
    // this point would start those polls again with no votes.
    const polls = new Map(doc.pages.flatMap((page) => page.els).filter((el) => el.type === 'poll').map((el) => [el.id, { ev: el.p.ev, evk: el.p.evk }]));
    const stamp = (snap: Snapshot): Snapshot => (polls.size ? {
      ...snap,
      doc: { ...snap.doc, pages: snap.doc.pages.map((page) => ({ ...page, els: page.els.map((el) => (polls.has(el.id) ? { ...el, p: { ...el.p, ...polls.get(el.id)! } } : el)) })) },
    } : snap);
    this.past = this.past.map(stamp);
    this.future = this.future.map(stamp);
    this.set({ doc, dirty: false });
    this.flush();
  }

  /** Swaps in a whole different document. Undo brings the old one back. */
  replace(doc: SpaceDoc, dirty = true) {
    const ready = settle(doc, (el, width, scale) => measureText(el, doc.theme, width, scale));
    this.change(ready, '', { pageId: ready.pages[0].id, sel: [], typing: null, dirty });
  }

  /** Puts another document's home page in place of the page being edited, with or without its theme. */
  applyLayout(from: SpaceDoc, withTheme: boolean) {
    const { doc } = this.state;
    const here = this.page;
    const look = withTheme ? { theme: from.theme, bg: from.bg, weather: from.weather, cursor: from.cursor, trail: from.trail } : {};
    const [first, ...rest] = from.pages;
    // A layout can bring pop-ups and tabs along. They only fit an otherwise empty site.
    const extra = doc.pages.length === 1 ? rest : [];
    const pages = [...doc.pages.map((page) => (page.id === here.id ? { ...page, els: first.els, auto: first.auto } : page)), ...extra];
    const next = settle({ ...doc, ...look, pages, ...(from.credit ? { credit: from.credit } : {}) }, (el, width, scale) => measureText(el, { ...doc.theme, ...look.theme }, width, scale));
    this.change(next, '', { sel: [], typing: null });
  }

  clearPage() {
    const { doc, device } = this.state;
    const here = this.page;
    this.change({ ...doc, pages: doc.pages.map((page) => (page.id === here.id ? { ...page, els: [], auto: device === 'd' ? 'm' : 'd' } : page)) }, '', { sel: [], typing: null });
  }

  /* ---- elements ---- */

  /** Changes the current page. `moved` says the change is to this layout's positions, so it stops following the other one. */
  private edit(fn: (els: El[]) => El[], key = '', moved = false, extra: Partial<EditorState> = {}) {
    const { doc, device } = this.state;
    const page = this.page;
    const els = fn(page.els);
    if (els === page.els) return;
    const auto = moved && page.auto === device ? null : page.auto;
    const next = derive({ ...page, els, auto }, this.measure);
    this.change({ ...doc, pages: doc.pages.map((item) => (item.id === page.id ? next : item)) }, key, extra);
  }

  private fitText(el: El): El {
    if (el.type !== 'text') return el;
    return {
      ...el,
      d: { ...el.d, h: this.measure(el, el.d.w, el.d.s ?? 1) },
      m: { ...el.m, h: this.measure(el, el.m.w, el.m.s ?? 1) },
    };
  }

  private remeasure() {
    const { doc } = this.state;
    const pages = doc.pages.map((page) => derive({ ...page, els: page.els.map((el) => this.fitText(el)) }, this.measure));
    this.set({ doc: { ...doc, pages } });
  }

  patch(ids: string[], fields: Partial<Pick<El, 'lock' | 'fx' | 'op'>>, key = '') {
    this.edit((els) => els.map((el) => (ids.includes(el.id) ? { ...el, ...fields } : el)), key);
  }

  props(ids: string[], p: Props, key = '') {
    const resize = Object.keys(p).some((name) => TEXTUAL.has(name));
    this.edit((els) => els.map((el) => {
      if (!ids.includes(el.id)) return el;
      const next = { ...el, p: { ...el.p, ...p } };
      return resize ? this.fitText(next) : next;
    }), key);
  }

  /** Moves or resizes elements on the layout being edited. */
  frames(map: ReadonlyMap<string, Frame>, key = '') {
    const { device } = this.state;
    this.edit((els) => els.map((el) => {
      const frame = map.get(el.id);
      if (!frame) return el;
      const next = { ...el, [device]: tidy(frame) };
      if (el.type === 'text') next[device] = { ...next[device], h: this.measure(el, next[device].w, next[device].s ?? 1) };
      return next;
    }), key, true);
  }

  /** Adds an element, in the middle of the screen or where it was dropped. */
  add(type: string, p: Props = {}, options: { at?: { x: number; y: number }; size?: [number, number]; exact?: Frame } = {}): string | undefined {
    const def = widget(type);
    if (!def) return undefined;
    const { device } = this.state;
    const page = this.page;
    const [w0, h0] = options.size ?? def.size;
    const most = device === 'm' ? WIDTH.m - 24 : WIDTH.d - 40;
    const small = device === 'm' && (type === 'sticker' || type === 'gif') ? 0.8 : 1;
    const w = Math.min(most, w0 * small);
    const h = def.ratio ? (h0 * w) / w0 : h0;
    const at = options.at ?? this.center();
    const frame: Frame = {
      x: Math.min(WIDTH[device] - w, Math.max(0, at.x - w / 2)),
      y: Math.max(0, at.y - h / 2), w, h,
    };
    // On a phone there's no spare room beside anything, so a tapped-in widget
    // opens a gap for itself instead of covering what's there.
    if (options.exact) Object.assign(frame, options.exact);
    const wedge = device === 'm' && !options.at && !options.exact && !isDecor({ id: '', type, p, d: frame, m: frame });
    if (wedge) frame.y = slot(page, at.y);
    else if (!options.at && !options.exact && device === 'd' && !isDecor({ id: '', type, p, d: frame, m: frame })) Object.assign(frame, openSpot(page, frame));
    else if (!options.at && !options.exact) {
      // Things tapped in rather than dropped shouldn't land exactly on one another.
      while (page.els.some((el) => !el[device].hide && Math.abs(el[device].x - frame.x) < 8 && Math.abs(el[device].y - frame.y) < 8)) {
        frame.x += 14;
        frame.y += 18;
      }
    }
    let el: El = { id: uid(), type, p: { ...def.p, ...p }, d: tidy(frame), m: tidy(frame) };
    if (type === 'text') el = { ...el, [device]: { ...el[device], h: this.measure(el, el[device].w, 1) } };
    const other: Device = device === 'd' ? 'm' : 'd';
    el = { ...el, [other]: mirror(el, page, device) };
    this.edit((els) => [...(wedge ? makeRoom(els, frame.y - 1, el.m.h + 12) : els), el], '', wedge, { sel: [el.id], typing: null });
    requestAnimationFrame(() => this.reveal(el.id));
    return el.id;
  }

  remove = (ids = this.state.sel) => {
    if (!ids.length) return;
    this.edit((els) => els.filter((el) => !ids.includes(el.id)), '', false, { sel: [], typing: null });
  };

  /** Takes elements off this layout only. */
  hide(ids: string[], hide: boolean) {
    const { device } = this.state;
    this.edit((els) => els.map((el) => (ids.includes(el.id) ? { ...el, [device]: { ...el[device], hide: hide || undefined } } : el)), '', true, hide ? { sel: [] } : {});
  }

  private copies(els: El[], shift: number): El[] {
    const groups = new Map<string, string>();
    const regroup = (g?: string) => {
      if (!g) return undefined;
      if (!groups.has(g)) groups.set(g, uid());
      return groups.get(g);
    };
    return els.map((el) => ({
      ...structuredClone(el), id: uid(), lock: undefined, g: regroup(el.g),
      d: { ...el.d, x: el.d.x + shift, y: el.d.y + shift }, m: { ...el.m, x: el.m.x + shift, y: el.m.y + shift },
    }));
  }

  duplicate = () => {
    const made = this.copies(this.selected(), 16);
    if (made.length) this.edit((els) => [...els, ...made], '', false, { sel: made.map((el) => el.id) });
  };

  copy = () => {
    this.clipboard = structuredClone(this.selected());
  };

  paste = () => {
    const made = this.copies(this.clipboard, 16);
    if (!made.length) return;
    this.clipboard = made;
    this.edit((els) => [...els, ...made], '', false, { sel: made.map((el) => el.id) });
  };

  group = () => {
    const ids = this.state.sel;
    if (ids.length < 2) return;
    const g = uid();
    this.edit((els) => els.map((el) => (ids.includes(el.id) ? { ...el, g } : el)));
    this.set({ multi: false });
  };

  ungroup = () => {
    const ids = this.state.sel;
    this.edit((els) => els.map((el) => (ids.includes(el.id) && el.g ? { ...el, g: undefined } : el)));
  };

  /** Everything grouped with any of these. */
  private mates(ids: string[]): string[] {
    const groups = new Set(this.page.els.filter((el) => ids.includes(el.id) && el.g).map((el) => el.g));
    return groups.size ? [...new Set([...ids, ...this.page.els.filter((el) => el.g && groups.has(el.g)).map((el) => el.id)])] : ids;
  }

  /** Restacks the selection. Later in the list is nearer the front. */
  order(where: 'front' | 'back' | 'up' | 'down') {
    const ids = this.state.sel;
    this.edit((els) => {
      const mine = els.filter((el) => ids.includes(el.id));
      const rest = els.filter((el) => !ids.includes(el.id));
      if (where === 'front') return [...rest, ...mine];
      if (where === 'back') return [...mine, ...rest];
      const at = where === 'up' ? els.findLastIndex((el) => ids.includes(el.id)) : els.findIndex((el) => ids.includes(el.id));
      const before = els.slice(0, at).filter((el) => !ids.includes(el.id)).length;
      const to = Math.min(rest.length, Math.max(0, before + (where === 'up' ? 1 : -1)));
      return [...rest.slice(0, to), ...mine, ...rest.slice(to)];
    });
  }

  /** Puts one element at a place in the stack, for the layers list. */
  restack(id: string, to: number) {
    this.edit((els) => {
      const el = els.find((item) => item.id === id);
      if (!el) return els;
      const rest = els.filter((item) => item.id !== id);
      return [...rest.slice(0, to), el, ...rest.slice(to)];
    });
  }

  nudge(dx: number, dy: number) {
    const { device } = this.state;
    const moving = this.selected().filter((el) => !el.lock);
    if (moving.length) this.frames(new Map(moving.map((el) => [el.id, { ...el[device], x: el[device].x + dx, y: el[device].y + dy }])), 'nudge');
  }

  /** Lines the selection up: with each other, or with the page when only one thing is selected. */
  align(how: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') {
    const { device } = this.state;
    const els = this.selected().filter((el) => !el.lock);
    if (!els.length) return;
    const all = bounds(els.map((el) => el[device]));
    const box = els.length > 1 ? all : { ...all, x: 0, w: WIDTH[device] };
    this.frames(new Map(els.map((el) => {
      const f = el[device];
      const x = how === 'left' ? box.x : how === 'center' ? box.x + (box.w - f.w) / 2 : how === 'right' ? box.x + box.w - f.w : f.x;
      const y = how === 'top' ? box.y : how === 'middle' ? box.y + (box.h - f.h) / 2 : how === 'bottom' ? box.y + box.h - f.h : f.y;
      return [el.id, { ...f, x, y }];
    })));
  }

  /* ---- selection ---- */

  /** Selects elements and whatever they're grouped with. `alone` reaches into a group for just one. */
  select(ids: string[], typing: string | null = null, alone = false) {
    this.set({ sel: alone || typing ? ids : this.mates(ids), typing });
  }

  toggle(id: string) {
    const { sel } = this.state;
    const mates = this.mates([id]);
    this.select(sel.includes(id) ? sel.filter((item) => !mates.includes(item)) : [...sel, id]);
  }

  setDevice(device: Device) {
    this.set({ device, live: null, guides: [], typing: null });
  }

  /** Closes gaps and overlaps on the phone layout. */
  tidyUp() {
    this.edit(tidyUp, '', true);
  }

  /** Throws away this layout's own positions and follows the other one again. */
  relayout() {
    const { doc, device } = this.state;
    const page = this.page;
    const next = derive({ ...page, auto: device }, this.measure);
    this.change({ ...doc, pages: doc.pages.map((item) => (item.id === page.id ? next : item)) }, '', { sel: [] });
  }

  /* ---- the whole site ---- */

  doc(patch: Partial<Omit<SpaceDoc, 'pages'>>, key = '') {
    this.change({ ...this.state.doc, ...patch }, key);
    if (patch.theme) this.remeasure();
  }

  theme(preset: ThemePreset) {
    this.doc({ theme: preset.theme, bg: preset.bg, weather: preset.weather ?? 'none', cursor: preset.cursor ?? '', trail: preset.trail ?? false });
  }

  addPage(title: string, { copy = false, hidden = false } = {}) {
    const { doc, device } = this.state;
    const name = title.trim() || 'New page';
    let slug = slugify(name) || 'page';
    while (doc.pages.some((page) => page.slug === slug)) slug += '-2';
    const page: Page = {
      id: uid(), slug, title: name.slice(0, 80), ...(hidden ? { hidden } : {}), auto: copy ? this.page.auto : device === 'd' ? 'm' : 'd',
      els: copy ? structuredClone(this.page.els).map((el) => ({ ...el, id: uid() })) : [],
    };
    this.change({ ...doc, pages: [...doc.pages, page] }, '', { pageId: page.id, sel: [], typing: null });
  }

  renamePage(id: string, title: string) {
    const { doc } = this.state;
    this.change({
      ...doc,
      pages: doc.pages.map((page, i) => {
        if (page.id !== id) return page;
        let slug = i === 0 ? '' : slugify(title) || page.slug;
        while (i > 0 && doc.pages.some((other) => other.id !== id && other.slug === slug)) slug += '-2';
        return { ...page, title: title.slice(0, 80), slug };
      }),
    }, 'page-' + id);
  }

  /** Puts a page in the page menu, or leaves it out. */
  hidePage(id: string, hidden: boolean) {
    const { doc } = this.state;
    this.change({ ...doc, pages: doc.pages.map((page) => (page.id === id ? { ...page, hidden: hidden || undefined } : page)) });
  }

  removePage(id: string) {
    const { doc, pageId } = this.state;
    if (doc.pages.length < 2 || doc.pages[0].id === id) return;
    const pages = doc.pages.filter((page) => page.id !== id);
    this.change({ ...doc, pages }, '', { pageId: pageId === id ? pages[0].id : pageId, sel: [], typing: null });
  }

  /** The home page stays first; the rest can trade places. */
  movePage(id: string, step: 1 | -1) {
    const { doc } = this.state;
    const at = doc.pages.findIndex((page) => page.id === id);
    const to = at + step;
    if (at < 1 || to < 1 || to >= doc.pages.length) return;
    const pages = [...doc.pages];
    [pages[at], pages[to]] = [pages[to], pages[at]];
    this.change({ ...doc, pages });
  }

  openPage(id: string) {
    this.set({ pageId: id, sel: [], typing: null, live: null, guides: [] });
  }
}

export function useEditor<T>(editor: Editor, pick: (state: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => pick(editor.state));
}

export const usePage = (editor: Editor): Page =>
  useEditor(editor, (state) => state.doc.pages.find((page) => page.id === state.pageId) ?? state.doc.pages[0]);
