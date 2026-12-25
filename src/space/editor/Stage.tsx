import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { Lock, RotateCw } from 'lucide-react';

import { SpaceContext, type SpaceContextValue } from '../context';
import { cursorValue } from '../cursors';
import { pageHeight, str, WIDTH, type Device, type El, type Frame } from '../doc';
import { bounds, snap } from '../layout';
import { Inside, placement } from '../Canvas';
import { Backdrop, themeVars } from '../Space';
import { artStyle, textStyle } from '../textStyle';
import { Weather } from '../Weather';
import { widget } from '../widgets';
import { DrawLayer } from './DrawLayer';
import { handleCursor, resize, scaleBy, settleAngle, type Handle } from './geometry';
import { useEditor, usePage, type Editor } from './store';

/**
 * The canvas being edited.
 *
 * Mouse: press selects and drags straight away. Touch: a swipe scrolls, a tap
 * selects, and after that the selected thing follows the finger; holding a
 * finger on something picks it up in one go. Two fingers resize and turn the
 * selection.
 */

interface StageProps {
  editor: Editor;
  owner?: string;
  assetUrls: SpaceContextValue['assetUrls'];
  /** Edited on a phone-sized screen, where the page fills the window. */
  compact: boolean;
  /** Double-click on something that isn't text. */
  onOpen: () => void;
  /** Asks for the list of layouts, from an empty page. */
  onLayouts: () => void;
}

type Point = { x: number; y: number };
type Gesture =
  | { kind: 'wait'; id: string | null; from: Point; touch: boolean; hold: number; additive: boolean; was: boolean }
  | { kind: 'move'; from: Point; start: Map<string, Frame>; others: Frame[]; moved: boolean; tap: string | null }
  | { kind: 'size'; from: Point; el: El; start: Frame; handle: Handle; others: Frame[] }
  | { kind: 'turn'; el: El; start: Frame; angle: number }
  | { kind: 'pinch'; el: El; start: Frame; gap: number; angle: number }
  | { kind: 'lasso'; from: Point; base: string[] };

const SLOP = { mouse: 3, touch: 9 };
const HOLD = 330;

const ElBox = memo(function ElBox({ el, device, spread, typing, editor }: { el: El; device: Device; spread: number; typing: boolean; editor: Editor }) {
  return (
    <div data-el={el.id} className="y-el" style={{ ...placement(el, device, spread), cursor: el.lock ? 'default' : 'move', zIndex: typing ? 1 : undefined }}>
      {typing ? <Typing el={el} device={device} editor={editor} /> : <Inside el={el} />}
    </div>
  );
});

/** A text element with a caret in it. The browser owns the text while it's being typed. */
function Typing({ el, device, editor }: { el: El; device: Device; editor: Editor }) {
  const ref = useRef<HTMLElement>(null);
  const first = useRef(str(el.p.t));
  const theme = useEditor(editor, (state) => state.doc.theme);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.textContent = first.current;
    // Older Firefox has no plaintext-only and drops the attribute.
    if (node.contentEditable !== 'plaintext-only') node.contentEditable = 'true';
    node.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }, []);

  const art = artStyle(el.p.art);
  return (
    <div className="y-text" style={textStyle(el, theme, el[device].s ?? 1)}>
      <span
        ref={ref} className={'y-text ' + (Object.keys(art).length ? 'y-art' : '')} style={{ ...art, display: 'inline-block', width: '100%' }}
        contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Text"
        onInput={(event) => editor.props([el.id], { t: event.currentTarget.innerText.replace(/\n$/, '') }, 'type-' + el.id)}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
        }}
        onBlur={() => editor.state.typing === el.id && editor.set({ typing: null })}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') editor.set({ typing: null });
        }}
      />
    </div>
  );
}

const CORNERS: Handle[] = ['nw', 'ne', 'se', 'sw'];
const SIDES: Handle[] = ['n', 'e', 's', 'w'];

export function Stage({ editor, owner, assetUrls, compact, onOpen, onLayouts }: StageProps) {
  const { doc, device, sel, typing, live, guides, multi, drawing } = useEditor(editor, (state) => state);
  const page = usePage(editor);
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [lasso, setLasso] = useState<Frame | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointer = useRef<Point>({ x: 0, y: 0 });
  const keys = useRef({ shift: false, alt: false });

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const fit = () => setRoom(node.clientWidth);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const width = WIDTH[device];
  const phoneFrame = device === 'm' && !compact;
  const scale = !room ? 1 : compact ? room / width : device === 'm' ? Math.min(1.12, (room - 48) / width) : Math.min(1.15, (room - 40) / width);
  const height = pageHeight(page, device);
  const spread = phoneFrame || compact ? width : room / scale;
  const scaleRef = useRef(scale);
  useLayoutEffect(() => { scaleRef.current = scale; }, [scale]);

  const context = useMemo<SpaceContextValue>(
    () => ({ owner, mode: 'edit', device, doc, theme: doc.theme, page, standalone: false, assetUrls, go: () => {} }),
    [owner, device, doc, page, assetUrls],
  );

  const toCanvas = useCallback((x: number, y: number): Point => {
    const box = canvas.current?.getBoundingClientRect();
    return box ? { x: (x - box.left) / scaleRef.current, y: (y - box.top) / scaleRef.current } : { x: 0, y: 0 };
  }, []);

  useEffect(() => {
    const center = () => {
      const box = scroller.current?.getBoundingClientRect();
      if (!box) return { x: WIDTH[editor.state.device] / 2, y: 200 };
      return { x: WIDTH[editor.state.device] / 2, y: toCanvas(0, box.top + box.height * (compact ? 0.32 : 0.45)).y };
    };
    const reveal = (id: string) => {
      const node = canvas.current?.querySelector('[data-el="' + CSS.escape(id) + '"]');
      const view = scroller.current;
      if (!node || !view) return;
      const box = node.getBoundingClientRect();
      const area = view.getBoundingClientRect();
      const low = area.bottom - (compact ? area.height * 0.45 : 40);
      if (box.top < area.top + 20 || box.bottom > low) {
        view.scrollBy({ top: box.top - area.top - Math.max(40, (low - area.top - box.height) / 2), behavior: 'smooth' });
      }
    };
    editor.attach(center, reveal);
  }, [editor, compact, toCanvas]);

  /* ---- gestures ---- */

  const update = useCallback(() => {
    const g = gesture.current;
    if (!g) return;
    const { device: on } = editor.state;
    const at = toCanvas(pointer.current.x, pointer.current.y);
    const reach = (keys.current.alt ? 0 : 7) / scaleRef.current;

    if (g.kind === 'move') {
      let dx = at.x - g.from.x;
      let dy = at.y - g.from.y;
      if (!g.moved && Math.hypot(dx, dy) * scaleRef.current < SLOP.mouse) return;
      g.moved = true;
      if (keys.current.shift) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const box = bounds([...g.start.values()]);
      const hit = snap({ ...box, x: box.x + dx, y: box.y + dy }, g.others, WIDTH[on], reach);
      const next = new Map([...g.start].map(([id, f]) => [id, { ...f, x: f.x + dx + hit.dx, y: f.y + dy + hit.dy }]));
      editor.set({ live: next, guides: hit.guides });
    } else if (g.kind === 'size') {
      const def = widget(g.el.type);
      const corner = g.handle.length === 2;
      const isText = g.el.type === 'text';
      const keep = corner && (isText || !!def?.ratio !== keys.current.shift);
      let dx = at.x - g.from.x;
      let dy = at.y - g.from.y;
      let lines: typeof guides = [];
      if (!g.start.r && !keep) {
        const edge = resize(g.start, g.handle, dx, dy, false, [8, 4]);
        const spot = {
          x: g.handle.includes('w') ? edge.x : edge.x + edge.w, y: g.handle.includes('n') ? edge.y : edge.y + edge.h, w: 0, h: 0,
        };
        const hit = snap(spot, g.others, WIDTH[on], reach);
        if (/[ew]/.test(g.handle)) dx += hit.dx;
        if (/[ns]/.test(g.handle)) dy += hit.dy;
        lines = hit.guides.filter((guide) => (guide.axis === 'x' ? /[ew]/ : /[ns]/).test(g.handle));
      }
      let next = resize(g.start, g.handle, dx, dy, keep, def?.min ?? [8, 4]);
      if (isText) {
        const s = corner ? (g.start.s ?? 1) * (next.w / g.start.w) : g.start.s;
        const h = editor.measure(g.el, next.w, s ?? 1);
        // The top edge stays put unless a top corner is being dragged.
        const y = g.handle.includes('n') ? g.start.y + g.start.h - h : g.start.y;
        next = { ...next, s, h, y: g.start.r ? next.y : y };
      }
      editor.set({ live: new Map([[g.el.id, next]]), guides: lines });
    } else if (g.kind === 'turn') {
      const cx = g.start.x + g.start.w / 2;
      const cy = g.start.y + g.start.h / 2;
      const now = (Math.atan2(at.y - cy, at.x - cx) * 180) / Math.PI;
      editor.set({ live: new Map([[g.el.id, { ...g.start, r: settleAngle((g.start.r ?? 0) + now - g.angle, keys.current.shift) }]]) });
    } else if (g.kind === 'lasso') {
      const box = { x: Math.min(at.x, g.from.x), y: Math.min(at.y, g.from.y), w: Math.abs(at.x - g.from.x), h: Math.abs(at.y - g.from.y) };
      setLasso(box);
      const caught = editor.page.els.filter((el) => {
        const f = el[on];
        return !f.hide && !el.lock && f.x < box.x + box.w && f.x + f.w > box.x && f.y < box.y + box.h && f.y + f.h > box.y;
      });
      editor.set({ sel: [...new Set([...g.base, ...caught.map((el) => el.id)])] });
    }
  }, [editor, toCanvas]);

  const beginMove = useCallback((from: Point, tap: string | null) => {
    const { device: on, sel: ids } = editor.state;
    const moving = editor.page.els.filter((el) => ids.includes(el.id) && !el.lock && !el[on].hide);
    if (!moving.length) return false;
    gesture.current = {
      kind: 'move', from, moved: false, tap,
      start: new Map(moving.map((el) => [el.id, el[on]])),
      others: editor.page.els.filter((el) => !ids.includes(el.id) && !el[on].hide && el.p.bleed !== true).map((el) => el[on]),
    };
    return true;
  }, [editor]);

  const finish = useCallback((commit: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    setLasso(null);
    if (!g) return;
    if (g.kind === 'wait') window.clearTimeout(g.hold);
    const { live: frames } = editor.state;
    if (frames && commit && g.kind !== 'lasso' && g.kind !== 'wait') editor.frames(frames);
    else editor.set({ live: null, guides: [] });
  }, [editor]);

  const down = (event: ReactPointerEvent) => {
    if (event.button !== 0 || gesture.current?.kind === 'pinch') return;
    // A second finger is the start of a pinch, handled below.
    if (event.pointerType === 'touch' && !event.isPrimary) return;
    const target = event.target as Element;
    if (typing && target.closest('[contenteditable]')) return;
    if (typing) editor.set({ typing: null });

    pointer.current = { x: event.clientX, y: event.clientY };
    keys.current = { shift: event.shiftKey, alt: event.altKey };
    const at = toCanvas(event.clientX, event.clientY);
    const touch = event.pointerType === 'touch';
    const grip = target.closest<HTMLElement>('[data-handle]')?.dataset.handle;
    const only = editor.selected()[0];

    if (grip && only) {
      event.preventDefault();
      const start = only[device];
      if (grip === 'turn') {
        const angle = (Math.atan2(at.y - start.y - start.h / 2, at.x - start.x - start.w / 2) * 180) / Math.PI;
        gesture.current = { kind: 'turn', el: only, start, angle };
      } else {
        const others = page.els.filter((el) => el.id !== only.id && !el[device].hide && el.p.bleed !== true).map((el) => el[device]);
        gesture.current = { kind: 'size', el: only, start, handle: grip as Handle, from: at, others };
      }
      return;
    }

    // The selection answers first, even where something else covers it.
    const onSelection = target.closest('[data-grab]');
    const id = onSelection ? null : target.closest<HTMLElement>('[data-el]')?.dataset.el ?? null;
    const additive = event.shiftKey || event.ctrlKey || event.metaKey || multi;

    if (onSelection && !additive) {
      event.preventDefault();
      beginMove(at, under(event.clientX, event.clientY));
      return;
    }
    const hitId = id ?? (onSelection ? under(event.clientX, event.clientY) : null);

    if (!touch) {
      event.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (!hitId) {
        if (!additive) editor.select([]);
        gesture.current = { kind: 'lasso', from: at, base: additive ? sel : [] };
        return;
      }
      if (additive) editor.toggle(hitId);
      else if (!sel.includes(hitId)) editor.select([hitId]);
      if (editor.state.sel.includes(hitId)) beginMove(at, null);
      return;
    }

    const hold = window.setTimeout(() => {
      const g = gesture.current;
      if (g?.kind !== 'wait' || !g.id) return;
      if (!editor.state.sel.includes(g.id)) editor.select([g.id]);
      navigator.vibrate?.(12);
      beginMove(g.from, null);
    }, HOLD);
    gesture.current = { kind: 'wait', id: hitId, from: at, touch, hold, additive, was: !!hitId && sel.includes(hitId) };
  };

  /** The topmost element at a point, ignoring the editor's own overlay. */
  const under = (x: number, y: number) =>
    document.elementsFromPoint(x, y).map((node) => node.closest<HTMLElement>('[data-el]')).find((node) => node && canvas.current?.contains(node))?.dataset.el ?? null;

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const g = gesture.current;
      if (!g || g.kind === 'pinch' || (event.pointerType === 'touch' && !event.isPrimary)) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      keys.current = { shift: event.shiftKey, alt: event.altKey };
      if (g.kind === 'wait') {
        const at = toCanvas(event.clientX, event.clientY);
        if (Math.hypot(at.x - g.from.x, at.y - g.from.y) * scaleRef.current > SLOP.touch) finish(false);
        return;
      }
      update();
    };
    const up = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && !event.isPrimary) return;
      const g = gesture.current;
      if (!g || g.kind === 'pinch') return;
      if (g.kind === 'wait') {
        finish(false);
        if (!g.id) {
          if (!g.additive) editor.select([]);
        } else if (g.additive) editor.toggle(g.id);
        else editor.select([g.id]);
        return;
      }
      const still = g.kind === 'move' && !g.moved;
      finish(true);
      if (!still || g.kind !== 'move') return;
      // A press on the selection that never moved: go through to what's there.
      const tapped = g.tap && editor.page.els.find((el) => el.id === g.tap);
      if (!tapped) return;
      const chosen = editor.state.sel.length === 1 && editor.state.sel[0] === tapped.id;
      if (!chosen) editor.select([tapped.id]);
      else if (event.pointerType === 'touch' && tapped.type === 'text' && !tapped.lock) editor.select([tapped.id], tapped.id);
    };
    const cancel = () => gesture.current?.kind !== 'pinch' && finish(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [editor, finish, toCanvas, update]);

  // Touch events as well as pointer events: only a non-passive touchmove can
  // stop the page scrolling once a held finger has picked something up.
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const spanOf = (event: TouchEvent) => {
      const [a, b] = [event.touches[0], event.touches[1]];
      return { gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), angle: (Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * 180) / Math.PI };
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const [el] = editor.selected();
      if (!el || el.lock || editor.state.sel.length !== 1 || editor.state.typing) return;
      event.preventDefault();
      finish(false);
      gesture.current = { kind: 'pinch', el, start: el[editor.state.device], ...spanOf(event) };
    };
    const move = (event: TouchEvent) => {
      const g = gesture.current;
      if (!g || g.kind === 'wait') return;
      if (event.cancelable) event.preventDefault();
      if (g.kind !== 'pinch' || event.touches.length !== 2) return;
      const now = spanOf(event);
      const min = widget(g.el.type)?.min ?? [8, 4];
      const k = Math.max(min[0] / g.start.w, Math.min(WIDTH[editor.state.device] * 1.3 / g.start.w, now.gap / g.gap));
      const frame = scaleBy(g.start, k);
      const boxed = widget(g.el.type)?.boxed;
      const r = boxed && Math.abs(now.angle - g.angle) < 12 ? g.start.r : settleAngle((g.start.r ?? 0) + now.angle - g.angle, false);
      if (g.el.type === 'text') {
        frame.s = (g.start.s ?? 1) * k;
        frame.h = editor.measure(g.el, frame.w, frame.s);
      }
      editor.set({ live: new Map([[g.el.id, { ...frame, r }]]) });
    };
    const end = (event: TouchEvent) => {
      if (gesture.current?.kind === 'pinch' && event.touches.length < 2) finish(true);
    };
    node.addEventListener('touchstart', start, { passive: false });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    const calm = (event: Event) => event.preventDefault();
    node.addEventListener('gesturestart', calm);
    return () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', end);
      node.removeEventListener('gesturestart', calm);
    };
  }, [editor, finish]);

  // Dragging near the top or bottom edge scrolls.
  const dragging = !!live || !!lasso;
  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    const tick = () => {
      const view = scroller.current;
      const g = gesture.current;
      if (view && g && g.kind !== 'pinch' && g.kind !== 'turn') {
        const box = view.getBoundingClientRect();
        const zone = compact ? 70 : 48;
        const over = pointer.current.y < box.top + zone ? pointer.current.y - box.top - zone : pointer.current.y > box.bottom - zone ? pointer.current.y - box.bottom + zone : 0;
        if (over) {
          const was = view.scrollTop;
          view.scrollTop += Math.max(-16, Math.min(16, over * 0.22));
          if (view.scrollTop !== was) update();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragging, compact, update]);

  /* ---- drawing ---- */

  const at = (el: El): Frame => live?.get(el.id) ?? el[device];
  const chosen = page.els.filter((el) => sel.includes(el.id) && !el[device].hide);
  const paper: CSSProperties = phoneFrame
    ? { width: width * scale, margin: '20px auto 120px', borderRadius: 26, overflow: 'hidden', boxShadow: '0 0 0 9px #0c1130, 0 18px 40px #0006' }
    : { width: '100%', minHeight: '100%' };

  return (
    <div
      ref={scroller} className={'ed-stage' + (dragging ? ' ed-dragging' : '')} onPointerDown={down}
      onDoubleClick={(event) => {
        const id = under(event.clientX, event.clientY);
        const el = page.els.find((item) => item.id === id);
        if (!el || el.lock) return;
        if (el.type === 'text') editor.select([el.id], el.id);
        else {
          if (el.g) editor.select([el.id], null, true);
          onOpen();
        }
      }}
    >
      <SpaceContext value={context}>
        <div className="y-root y-vars y-editing" style={{ ...themeVars(doc.theme), ...paper, position: 'relative', cursor: cursorValue(doc.cursor) }}>
          <Backdrop doc={doc} zoom={scale} style={{ position: 'absolute', inset: 0 }} />
          <div ref={canvas} style={{ position: 'relative', width: width * scale, height: height * scale + (compact ? 320 : phoneFrame ? 60 : 200), margin: '0 auto' }}>
            {!phoneFrame && !compact && <div className="ed-column" />}
            <div className="y-canvas" style={{ width, height, transform: 'scale(' + scale + ')' }}>
              {page.els.map((el) => el[device].hide ? null : (
                <ElBox key={el.id} el={live?.has(el.id) ? { ...el, [device]: live.get(el.id) } : el} device={device} spread={spread} typing={typing === el.id} editor={editor} />
              ))}
            </div>

            {!page.els.length && (
              <div className="ed-empty">
                <p>{compact ? 'This page is empty. Tap Add to put something on it.' : 'This page is empty. Drag something in from the left.'}</p>
                <button type="button" className="ed-btn" onPointerDown={(event) => event.stopPropagation()} onClick={onLayouts}>Start from a layout</button>
              </div>
            )}

            {drawing && <DrawLayer editor={editor} theme={doc.theme} width={width} height={height + (compact ? 0 : 100)} scale={scale} />}

            {guides.map((guide, i) => (
              <span
                key={i} className="ed-guide"
                style={guide.axis === 'x'
                  ? { left: guide.at * scale, top: guide.from * scale, height: (guide.to - guide.from) * scale, width: 1.5 }
                  : { top: guide.at * scale, left: guide.from * scale, width: (guide.to - guide.from) * scale, height: 1.5 }}
              />
            ))}
            {lasso && <span className="ed-lasso" style={{ left: lasso.x * scale, top: lasso.y * scale, width: lasso.w * scale, height: lasso.h * scale }} />}

            {chosen.map((el) => (
              <Outline
                key={el.id} el={el} f={at(el)} scale={scale} spread={spread} width={width} device={device}
                alone={chosen.length === 1} typing={typing === el.id} busy={dragging} compact={compact}
              />
            ))}
          </div>
          {!compact && <Weather kind={doc.weather} trail={false} contained />}
        </div>
      </SpaceContext>
    </div>
  );
}

function Outline({ el, f, scale, spread, width, device, alone, typing, busy, compact }: {
  el: El; f: Frame; scale: number; spread: number; width: number; device: Device; alone: boolean; typing: boolean; busy: boolean; compact: boolean;
}) {
  const bleed = el.p.bleed === true;
  const w = (bleed ? spread : f.w) * scale;
  const h = f.h * scale;
  const small = Math.min(w, h) < 54;
  const text = el.type === 'text';
  const sides = SIDES.filter((side) => {
    if (text && (side === 'n' || side === 's')) return false;
    if (widget(el.type)?.ratio && el.type !== 'image') return false;
    if (bleed && (side === 'e' || side === 'w')) return false;
    return side === 'n' || side === 's' ? w > 70 : h > (text ? 0 : 60);
  });
  const corners = bleed ? [] : small && compact ? (['se'] as Handle[]) : CORNERS;
  return (
    <div
      className={'ed-outline' + (el.lock ? ' ed-locked' : '')} data-grab={typing || el.lock ? undefined : ''}
      style={{
        left: (bleed ? (width - spread) / 2 : f.x) * scale, top: f.y * scale, width: w, height: h,
        transform: f.r ? 'rotate(' + f.r + 'deg)' : undefined, pointerEvents: typing || el.lock ? 'none' : undefined,
      }}
    >
      {el.lock && <span className="ed-lock"><Lock size={13} aria-hidden="true" /></span>}
      {alone && !typing && !el.lock && (
        <>
          {[...corners, ...sides].map((handle) => (
            <span key={handle} data-handle={handle} className={'ed-handle ed-h-' + handle} style={{ cursor: handleCursor(handle, f.r) }} />
          ))}
          {!bleed && (
            <span data-handle="turn" className="ed-turn" style={{ transform: 'rotate(' + -(f.r ?? 0) + 'deg)' }}><RotateCw size={14} aria-hidden="true" /></span>
          )}
          {busy && <span className="ed-size" style={{ transform: 'translateX(-50%) rotate(' + -(f.r ?? 0) + 'deg)' }}>{Math.round(f.w)} × {Math.round(f.h)}{f.r ? ' · ' + Math.round(f.r) + '°' : ''}{device === 'm' ? ' phone' : ''}</span>}
        </>
      )}
    </div>
  );
}
