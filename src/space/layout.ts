import { WIDTH, type Device, type El, type Frame, type Page } from './doc';

/**
 * Working out one layout from the other.
 *
 * Computer to phone is the hard direction. Things that carry the page (text,
 * widgets, pictures) are put in reading order and stacked; decoration
 * (stickers, badges) stays pinned to whatever it was sitting on; and shapes
 * drawn behind other things are redrawn around wherever those things ended up.
 */

/** How tall a text element is at a given width and text size. */
export type Measure = (el: El, width: number, scale: number) => number;

const MARGIN = 12;
const GAP = 12;
const COLUMN = WIDTH.m - MARGIN * 2;

const DECOR = new Set(['sticker', 'gif', 'badge88']);
const right = (f: Frame) => f.x + f.w;
const bottom = (f: Frame) => f.y + f.h;
const cx = (f: Frame) => f.x + f.w / 2;
const cy = (f: Frame) => f.y + f.h / 2;

const inside = (inner: Frame, outer: Frame) =>
  cx(inner) > outer.x && cx(inner) < right(outer) && cy(inner) > outer.y && cy(inner) < bottom(outer);

export const isDecor = (el: El) =>
  DECOR.has(el.type) || ((el.type === 'image' || el.type === 'shape' || el.type === 'drawing') && el.d.w < 130 && el.d.h < 130);

/** How far apart two boxes are, 0 when they touch. */
function distance(a: Frame, b: Frame): number {
  const dx = Math.max(0, a.x - right(b), b.x - right(a));
  const dy = Math.max(0, a.y - bottom(b), b.y - bottom(a));
  return Math.hypot(dx, dy) + (dx || dy ? 0 : Math.hypot(cx(a) - cx(b), cy(a) - cy(b)) / 10000);
}

/** The share of `a` that `b` covers. */
function covered(a: Frame, b: Frame): number {
  const w = Math.min(right(a), right(b)) - Math.max(a.x, b.x);
  const h = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / (a.w * a.h) : 0;
}

/** Stickers piled on one another, which travel together. */
interface Pile {
  els: El[];
  box: Frame;
}

function piles(decor: El[]): Pile[] {
  const out: Pile[] = [];
  for (const el of decor) {
    const touching = out.filter((pile) => pile.els.some((other) =>
      isLabel(el, [other]) || isLabel(other, [el]) || Math.max(covered(el.d, other.d), covered(other.d, el.d)) > 0.25));
    const els = [...touching.flatMap((pile) => pile.els), el];
    out.push({ els, box: bounds(els.map((item) => item.d)) });
    for (const pile of touching) out.splice(out.indexOf(pile), 1);
  }
  return out;
}

/** Id prefix of the stand-in for a loose pile while things are being ordered. */
const PILE = 'pile:';
const isPile = (el: El) => el.id.startsWith(PILE);

const GRIDS = new Set(['top8', 'friends', 'photos']);

/** A word or two under a sticker, like the name of a desktop icon. */
const isLabel = (el: El, decor: El[]) =>
  el.type === 'text' && el.d.w <= 130 && el.d.h <= 34 &&
  decor.some((other) => el.d.y - bottom(other.d) < 12 && el.d.y > cy(other.d) && Math.abs(cx(el.d) - cx(other.d)) < 20);

/** Small things that can share a line on a phone. */
const SMALL = new Set(['image', 'button', 'shape', 'counter', 'text']);

/**
 * Reading order, by cutting the page wherever a straight line fits between
 * things: across first, then down. A two-column profile comes out as header,
 * whole left column, whole right column, which is how a person would read it.
 * A row whose pieces are all small stays together.
 */
function readingOrder(els: El[], horizontal = true, stuck = false): El[][] {
  if (els.length <= 1) return els.length ? [els] : [];

  const start = (el: El) => (horizontal ? el.d.y : el.d.x);
  const end = (el: El) => (horizontal ? bottom(el.d) : right(el.d));
  const sorted = [...els].sort((a, b) => start(a) - start(b));
  const groups: El[][] = [[sorted[0]]];
  const gaps: number[] = [];
  let edge = end(sorted[0]);
  for (const el of sorted.slice(1)) {
    // Boxes that overlap by a few pixels are still side by side to the eye.
    if (start(el) >= edge - 14) {
      groups.push([el]);
      gaps.push(start(el) - edge);
    } else groups[groups.length - 1].push(el);
    edge = Math.max(edge, end(el));
  }
  if (horizontal) joinHeadings(groups);
  else {
    // A thin gap beside a wide one is inside a column, like a number next to its text.
    const widest = Math.max(...gaps);
    for (let i = gaps.length - 1; i >= 0; i--) if (gaps[i] < widest * 0.4) groups.splice(i, 2, [...groups[i], ...groups[i + 1]]);
  }

  if (groups.length === 1) {
    if (stuck) {
      const loose = els.filter(isPile).sort((a, b) => a.d.x - b.d.x);
      const rest = els.filter((el) => !isPile(el)).sort((a, b) => a.d.y - b.d.y || a.d.x - b.d.x).map((el) => [el]);
      return loose.length ? [loose, ...rest] : rest;
    }
    return readingOrder(els, !horizontal, true);
  }
  if (!horizontal) {
    // Loose stickers beside something get a line of their own above it.
    const loose = groups.filter((group) => group.every(isPile)).flat();
    const rest = groups.filter((group) => !group.every(isPile));
    if (loose.length && rest.length) return [loose, ...readingOrder(rest.flat(), true)];
    if (loose.length) return [loose];
  }
  if (!horizontal && groups.every((group) => group.length === 1)) {
    const row = groups.map(([el]) => el);
    if (row.every((el) => SMALL.has(el.type) && el.d.w <= 330 && el.d.h < 260)) return [row];
  }
  return groups.flatMap((group) => readingOrder(group, !horizontal));
}

/** The columns a set of elements falls into, left to right. */
function columnsOf(els: El[]): El[][] {
  const out: El[][] = [];
  let edge = -Infinity;
  for (const el of [...els].sort((a, b) => a.d.x - b.d.x)) {
    if (el.d.x >= edge - 14) out.push([el]);
    else out[out.length - 1].push(el);
    edge = Math.max(edge, right(el.d));
  }
  return out;
}

/** Headings side by side belong to the columns under them, so the two rows are read as one. */
function joinHeadings(groups: El[][]) {
  for (let i = groups.length - 2; i >= 0; i--) {
    const row = groups[i];
    if (row.length < 2 || !row.every((el) => el.type === 'text' && el.d.h < 110)) continue;
    const columns = columnsOf([...row, ...groups[i + 1]]);
    if (columns.length < 2 || !columns.every((column) => column.some((el) => row.includes(el)) && column.some((el) => !row.includes(el)))) continue;
    groups.splice(i, 2, [...row, ...groups[i + 1]]);
  }
}

/** A rule drawn down the page, like the margin of notebook paper. */
const isRule = (el: El) => el.type === 'shape' && el.d.w < 30 && el.d.h > 160 && el.d.h > el.d.w * 6;

function mobileSize(el: El, measure: Measure, room: number): { w: number; h: number; s?: number } {
  const { w, h } = el.d;
  const scale = el.d.s ?? 1;

  if (el.type === 'text') {
    const size = (typeof el.p.z === 'number' ? el.p.z : 16) * scale;
    const s = scale * Math.min(1, Math.max(room / w, Math.min(1, 15 / size)));
    const width = Math.min(room, Math.max(w, size * s < 20 ? room : 0));
    return { w: width, h: measure(el, width, s), s };
  }
  if (el.type === 'video') return { w: room, h: (h * room) / w };
  if (el.type === 'image' || el.type === 'shape' || el.type === 'drawing' || el.type === 'slides') {
    const width = Math.min(room, w);
    return { w: width, h: (h * width) / w };
  }
  // Page names that fit on one line of a computer usually need two on a phone.
  if (el.type === 'nav' && el.p.face !== 'bar' && w > room) return { w: room, h: Math.max(h, 40) * 1.9 };
  if (el.type === 'button') return { w: Math.min(room, w), h: Math.max(h, 44) };
  if (el.type === 'counter') return { w: Math.min(room, w), h };
  if (el.type === 'divider' || el.type === 'marquee') return { w: room, h };
  // Pictures in a grid are square, so the grid's height goes with its width.
  if (GRIDS.has(el.type)) return { w: room, h: 74 + (Math.max(h, 90) - 74) * Math.min(1.25, room / w) };
  if (el.type === 'embed' || el.type === 'code' || el.type === 'napplet') return { w: room, h };
  // Widgets fill the column. One that was much wider needs more height for the same content.
  return { w: room, h: h * Math.min(1.3, Math.max(1, w / room / 1.4)) };
}

interface Card {
  back: El;
  on: El[];
}

/** Id prefix of the stand-in for a card while things are being ordered. */
const CARD = 'card:';

/** Reading order that finishes everything on one card before going on to what's beside it. */
function inCards(els: El[], cards: Card[]): El[][] {
  // Biggest first, so a card on top of another is taken care of inside it.
  const open = cards.filter(({ on }) => on.some((el) => els.includes(el))).sort((a, b) => b.back.d.w * b.back.d.h - a.back.d.w * a.back.d.h);
  const taken = new Set<string>();
  const inner = new Map<string, El[]>();
  for (const { back, on } of open) {
    const mine = els.filter((el) => !taken.has(el.id) && (on.includes(el) || (isPile(el) && inside(el.d, back.d))));
    if (mine.length < 2 || mine.length === els.length) continue;
    mine.forEach((el) => taken.add(el.id));
    inner.set(CARD + back.id, mine);
  }
  const blocks = open.filter(({ back }) => inner.has(CARD + back.id)).map(({ back }): El => ({ ...back, id: CARD + back.id, type: 'card' }));
  return readingOrder([...els.filter((el) => !taken.has(el.id)), ...blocks])
    .flatMap((leaf) => (leaf.some((el) => inner.has(el.id)) ? leaf.flatMap((el) => (inner.has(el.id) ? inCards(inner.get(el.id)!, cards) : [[el]])) : [leaf]));
}

/** The phone layout for a page designed on a computer. */
export function toMobile(els: El[], measure: Measure): El[] {
  const rules = els.filter((el) => !el.d.hide && isRule(el));
  const visible = els.filter((el) => !el.d.hide && !rules.includes(el));
  const plain = visible.filter(isDecor);
  const decor = visible.filter((el) => isDecor(el) || isLabel(el, plain));
  const index = new Map(els.map((el, i) => [el.id, i]));
  const result = new Map<string, Frame>();

  // Shapes with things on top of them are backdrops.
  const backdrops = new Map<string, El[]>();
  for (const el of visible) {
    // A picture across the window with things on it is one too.
    if (!(el.type === 'shape' || (el.type === 'image' && el.p.bleed === true)) || isDecor(el)) continue;
    const on = visible.filter(
      (other) => index.get(other.id)! > index.get(el.id)! && !decor.includes(other) && inside(other.d, el.d),
    );
    if (on.length) backdrops.set(el.id, on);
  }

  // Stickers stuck to something stay stuck to it. The rest take part in the order.
  const anchors = visible.filter((el) => !decor.includes(el));
  const stuck: Pile[] = [];
  const loose = new Map<string, Pile>();
  for (const pile of piles(decor)) {
    if (anchors.some((el) => covered(pile.box, el.d) > 0.12)) stuck.push(pile);
    else loose.set(PILE + pile.els[0].id, pile);
  }
  const standIns = [...loose].map(([id, pile]): El => ({ ...pile.els[0], id, d: pile.box }));

  const content = [...anchors.filter((el) => !backdrops.has(el.id)), ...standIns];
  const padded = new Set([...backdrops.values()].flat().map((el) => el.id));

  let y = MARGIN;
  let before: El | null = null;
  let wasPadded = false;
  const leaves: El[][] = [];
  for (const leaf of inCards(content, [...backdrops].flatMap(([id, on]) => {
    const back = els[index.get(id)!];
    return back.p.bleed === true ? [] : [{ back, on }];
  }))) {
    const last = leaves.at(-1);
    if (last?.every(isPile) && leaf.every(isPile) && last.length + leaf.length <= 5) last.push(...leaf);
    else leaves.push([...leaf]);
  }
  for (const leaf of leaves) {
    const pad = leaf.some((el) => padded.has(el.id)) ? 12 : 0;
    const room = COLUMN - pad * 2;
    if (!!pad !== wasPadded) y += 14;
    wasPadded = !!pad;

    if (leaf.every(isPile)) {
      const boxes = leaf.map((el) => loose.get(el.id)!);
      const sizes = boxes.map(({ box }) => Math.min(1, Math.max(0.6, 92 / box.w), 200 / box.w));
      const total = boxes.reduce((sum, { box }, i) => sum + box.w * sizes[i], 0);
      const space = Math.min(26, (room - total) / Math.max(1, boxes.length - 1));
      const fit = Math.min(1, room / total);
      const tall = Math.max(...boxes.map(({ box }, i) => box.h * sizes[i] * fit));
      let x = (WIDTH.m - Math.min(room, total + Math.max(0, space) * (boxes.length - 1))) / 2;
      boxes.forEach((pile, i) => {
        const k = sizes[i] * fit;
        place(pile, { x, y: y + (tall - pile.box.h * k) / 2 }, k, result);
        x += pile.box.w * k + Math.max(0, space);
      });
      y += tall + GAP;
      continue;
    }

    if (leaf.length > 1) {
      // A row of small things: up to three to a line, shrunk to share it.
      const per = Math.min(leaf.length, leaf.every((el) => el.d.w <= 130) ? 3 : 2);
      const cell = (room - GAP * (per - 1)) / per;
      for (let i = 0; i < leaf.length; i += per) {
        const line = leaf.slice(i, i + per);
        const sizes = line.map((el) => mobileSize(el, measure, line.length === 1 ? room : cell));
        const total = sizes.reduce((sum, size) => sum + size.w, 0) + GAP * (line.length - 1);
        const tall = Math.max(...sizes.map((size) => size.h));
        let x = (WIDTH.m - total) / 2;
        line.forEach((el, k) => {
          result.set(el.id, { ...sizes[k], x, y: y + (tall - sizes[k].h) / 2, r: el.d.r });
          x += sizes[k].w + GAP;
        });
        y += tall + GAP;
      }
      continue;
    }

    const [el] = leaf;
    // Bands across the window that touched on a computer still touch.
    if (el.p.bleed === true && (el.d.y <= 4 || (before?.p.bleed === true && el.d.y - bottom(before.d) < 6))) y -= before ? GAP : MARGIN;
    before = el;
    const size = mobileSize(el, measure, el.p.bleed === true ? WIDTH.m : room);
    // A tilted box pokes out above and below its own height.
    const tilt = el.d.r ? Math.min(14, Math.abs(Math.sin((el.d.r * Math.PI) / 180)) * size.w * 0.5) : 0;
    y += tilt;
    result.set(el.id, { ...size, x: (WIDTH.m - size.w) / 2, y, r: el.d.r });
    y += size.h + GAP + tilt;
  }

  for (const [id, on] of backdrops) {
    const el = els[index.get(id)!];
    const frames = on.flatMap((child) => result.get(child.id) ?? []);
    if (!frames.length) continue;
    const top = Math.min(...frames.map((f) => f.y)) - 12;
    const low = Math.max(...frames.map(bottom)) + 12;
    const bleed = el.p.bleed === true;
    result.set(id, { x: bleed ? 0 : 6, y: top, w: bleed ? WIDTH.m : WIDTH.m - 12, h: low - top, r: el.d.r });
  }

  for (const rule of rules) {
    const behind = [...backdrops.keys()].map((id) => els[index.get(id)!]).find((el) => cx(rule.d) > el.d.x && cx(rule.d) < right(el.d) && covered(rule.d, el.d) > 0.5);
    const box = behind && result.get(behind.id);
    if (box) result.set(rule.id, { x: box.x + ((rule.d.x - behind.d.x) / behind.d.w) * box.w, y: box.y, w: rule.d.w, h: box.h });
  }

  for (const pile of stuck) {
    const spot = pin(pile.box, 'm', anchors, (el) => el.d, result);
    if (spot) place(pile, spot, spot.k, result);
  }

  return els.map((el) => {
    const m = result.get(el.id);
    return { ...el, m: m ? tidy(m) : { ...tidy({ ...el.d, w: Math.min(el.d.w, COLUMN), x: MARGIN }), hide: true } };
  });
}

function place(pile: Pile, at: { x: number; y: number }, k: number, result: Map<string, Frame>) {
  for (const el of pile.els) {
    const { x, y, w, h, r, s } = el.d;
    const frame: Frame = { x: at.x + (x - pile.box.x) * k, y: at.y + (y - pile.box.y) * k, w: w * k, h: h * k, r };
    if (el.type === 'text') frame.s = (s ?? 1) * k;
    result.set(el.id, frame);
  }
}

/** Where a sticker goes on the other layout: same spot on the thing it was stuck to. */
function pin(box: Frame, to: Device, anchors: El[], from: (el: El) => Frame, placed: Map<string, Frame>): { x: number; y: number; k: number } | null {
  let best: El | null = null;
  let near = Infinity;
  for (const other of anchors) {
    if (!placed.has(other.id)) continue;
    const gap = distance(box, from(other)) - covered(box, from(other));
    if (gap < near) {
      near = gap;
      best = other;
    }
  }
  if (!best) return null;

  const a = from(best);
  const b = placed.get(best.id)!;
  const k = to === 'm' ? Math.min(1, Math.max(0.62, 90 / box.w), 220 / box.w) : 1.15;
  const w = box.w * k;
  const h = box.h * k;
  const fx = Math.min(1.08, Math.max(-0.08, (cx(box) - a.x) / a.w));
  const fy = Math.min(1.1, Math.max(-0.1, (cy(box) - a.y) / a.h));
  return {
    x: Math.min(WIDTH[to] - w - 2, Math.max(2, b.x + b.w * fx - w / 2)),
    y: Math.max(0, b.y + b.h * fy - h / 2),
    k,
  };
}

/** The computer layout for a page designed on a phone: the same column, larger, in the middle. */
export function toDesktop(els: El[], measure: Measure): El[] {
  const k = 1.4;
  const left = (WIDTH.d - WIDTH.m * k) / 2;
  return els.map((el) => {
    if (el.m.hide) return { ...el, d: { ...el.d, hide: true } };
    const w = el.m.w * k;
    const d: Frame = { x: left + el.m.x * k, y: el.m.y * k, w, h: el.m.h * k, r: el.m.r };
    if (el.type === 'text') {
      // Set a little smaller than the scale, so it never takes more room than it had.
      const s = (el.m.s ?? 1) * 1.25;
      Object.assign(d, { s, h: measure(el, w, s) });
    }
    return { ...el, d: tidy(d) };
  });
}

/** Where a new element goes on the layout that isn't being edited. */
export function mirror(el: El, page: Page, from: Device): Frame {
  const to: Device = from === 'd' ? 'm' : 'd';
  const others = page.els.filter((other) => other.id !== el.id && !other[to].hide && !other[from].hide);
  const decor = isDecor({ ...el, d: el[from] });
  if (decor) {
    const placed = new Map(others.map((other) => [other.id, other[to]]));
    const box = el[from];
    const spot = pin(box, to, others.filter((other) => !isDecor(other)), (other) => other[from], placed);
    if (spot) return tidy({ x: spot.x, y: spot.y, w: box.w * spot.k, h: box.h * spot.k, r: box.r });
  }
  const low = others.reduce((max, other) => Math.max(max, bottom(other[to])), 0);
  const w = Math.min(to === 'm' ? COLUMN : 560, el[from].w * (to === 'm' ? 1 : 1.3));
  const keep = decor || el.type === 'image' || el.type === 'video';
  const h = keep ? (el[from].h * w) / el[from].w : el[from].h;
  return tidy({ x: (WIDTH[to] - w) / 2, y: low + 20, w, h, r: el[from].r, s: el[from].s });
}

/** Where to slip something new into a phone page: under whatever is nearest above `y`. */
export function slot(page: Page, y: number): number {
  const above = page.els.filter((el) => !el.m.hide && !isDecor(el) && el.p.bleed !== true && cy(el.m) < y && el.m.h < 900);
  return above.length ? Math.max(...above.map((el) => bottom(el.m))) + GAP : MARGIN;
}

/** The nearest open spot for something new on the computer layout, looking down from where it would have gone. */
export function openSpot(page: Page, box: Frame): { x: number; y: number } {
  const taken = page.els.filter((el) => !el.d.hide && !isDecor(el) && el.type !== 'shape').map((el) => el.d);
  if (!taken.length) return { x: box.x, y: 40 };
  const places = [box.x, 20, WIDTH.d - 20 - box.w].filter((x) => x >= 0);
  const low = Math.max(box.y, ...taken.map(bottom)) + GAP * 2;
  for (let y = Math.max(20, box.y); y < low; y += 20) {
    for (const x of places) {
      const spot = { x: x - 8, y: y - 8, w: box.w + 16, h: box.h + 16 };
      if (!taken.some((f) => covered(spot, f) > 0)) return { x, y };
    }
  }
  return { x: box.x, y: low };
}

/** Moves everything from `y` down out of the way. */
export const makeRoom = (els: El[], y: number, h: number): El[] =>
  els.map((el) => {
    if (cy(el.m) >= y) return { ...el, m: tidy({ ...el.m, y: el.m.y + h }) };
    // A backdrop that reaches past the gap stretches to go around it.
    return bottom(el.m) > y + 20 && el.type === 'shape' ? { ...el, m: tidy({ ...el.m, h: el.m.h + h }) } : el;
  });

/**
 * Closes gaps and separates overlaps on the phone layout, keeping everything's
 * order, size, and sideways position. Things side by side stay side by side.
 */
export function tidyUp(els: El[]): El[] {
  const shown = els.filter((el) => !el.m.hide);
  const index = new Map(els.map((el, i) => [el.id, i]));
  const isBackdrop = (el: El) =>
    el.type === 'shape' && !isDecor(el) && shown.some((other) => index.get(other.id)! > index.get(el.id)! && !isDecor(other) && inside(other.m, el.m));
  const backdrops = shown.filter(isBackdrop);
  const content = shown.filter((el) => !isDecor(el) && !backdrops.includes(el)).sort((a, b) => a.m.y - b.m.y);

  const rows: El[][] = [];
  for (const el of content) {
    const row = rows.at(-1);
    const beside = row?.every((other) => (el.m.x >= right(other.m) - 10 || right(el.m) <= other.m.x + 10) && el.m.y < cy(other.m));
    if (row && beside) row.push(el);
    else rows.push([el]);
  }

  const placed = new Map<string, Frame>();
  const holder = (el: El) => backdrops.find((back) => inside(el.m, back.m))?.id;
  let y = rows[0]?.[0].p.bleed === true ? Math.min(MARGIN, Math.max(0, rows[0][0].m.y)) : MARGIN;
  let within: string | undefined;
  for (const row of rows) {
    const now = holder(row[0]);
    if (now !== within) y += 24;
    within = now;
    const top = Math.min(...row.map((el) => el.m.y));
    for (const el of row) placed.set(el.id, { ...el.m, y: y + el.m.y - top });
    y = Math.max(...row.map((el) => bottom(placed.get(el.id)!))) + GAP;
  }
  for (const back of backdrops) {
    const frames = shown.filter((el) => placed.has(el.id) && inside(el.m, back.m)).map((el) => placed.get(el.id)!);
    if (!frames.length) continue;
    const box = bounds(frames);
    placed.set(back.id, { ...back.m, y: box.y - GAP, h: box.h + GAP * 2 });
  }
  const anchors = content;
  for (const el of shown.filter(isDecor)) {
    const near = anchors.reduce<El | null>((best, other) => (!best || distance(el.m, other.m) < distance(el.m, best.m) ? other : best), null);
    if (near) placed.set(el.id, { ...el.m, y: Math.max(0, el.m.y + placed.get(near.id)!.y - near.m.y) });
  }
  return els.map((el) => (placed.has(el.id) ? { ...el, m: tidy(placed.get(el.id)!) } : el));
}

export function derive(page: Page, measure: Measure): Page {
  if (page.auto === 'm') return { ...page, els: toMobile(page.els, measure) };
  if (page.auto === 'd') return { ...page, els: toDesktop(page.els, measure) };
  return page;
}

export function tidy(f: Frame): Frame {
  const out: Frame = { x: Math.round(f.x), y: Math.round(f.y), w: Math.round(f.w), h: Math.round(f.h) };
  if (f.r) out.r = Math.round(f.r * 10) / 10;
  if (f.s && Math.abs(f.s - 1) > 0.005) out.s = Math.round(f.s * 1000) / 1000;
  if (f.hide) out.hide = true;
  return out;
}

/* ---- snapping ---- */

export interface Guide {
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
}

const edges = (f: Frame, axis: 'x' | 'y') => (axis === 'x' ? [f.x, cx(f), right(f)] : [f.y, cy(f), bottom(f)]);

/** Nudges a moving box so its edges or middle line up with something, and says which lines to draw. */
export function snap(box: Frame, others: Frame[], width: number, reach: number) {
  const guides: Guide[] = [];
  const shift = { x: 0, y: 0 };

  for (const axis of ['x', 'y'] as const) {
    const targets: { at: number; f: Frame | null }[] = others.flatMap((f) => edges(f, axis).map((at) => ({ at, f })));
    if (axis === 'x') {
      const margin = width === WIDTH.m ? MARGIN : 20;
      for (const at of [width / 2, 0, width, margin, width - margin]) targets.push({ at, f: null });
    }
    let best = reach;
    let hit: { at: number; f: Frame | null } | null = null;
    for (const line of edges(box, axis)) {
      for (const target of targets) {
        if (Math.abs(target.at - line) < Math.abs(best)) {
          best = target.at - line;
          hit = target;
        }
      }
    }
    if (!hit) continue;
    shift[axis] = best;
    const span = hit.f ?? { x: 0, y: box.y - 40, w: width, h: box.h + 80 };
    guides.push(
      axis === 'x'
        ? { axis, at: hit.at, from: Math.min(box.y, span.y), to: Math.max(bottom(box), bottom(span)) }
        : { axis, at: hit.at, from: Math.min(box.x, span.x), to: Math.max(right(box), right(span)) },
    );
  }
  return { dx: shift.x, dy: shift.y, guides };
}

export function bounds(frames: Frame[]): Frame {
  const x = Math.min(...frames.map((f) => f.x));
  const y = Math.min(...frames.map((f) => f.y));
  return { x, y, w: Math.max(...frames.map(right)) - x, h: Math.max(...frames.map(bottom)) - y };
}
