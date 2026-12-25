import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, Undo2, X } from 'lucide-react';

import { color, type Theme } from '../doc';
import type { Editor } from './store';

/** Drawing straight onto the page. Everything drawn before Done becomes one element. */

type Point = [number, number];
interface Stroke {
  c: string;
  w: number;
  points: Point[];
}

const INKS = ['@accent', '@accent2', '@text', '#ff2d9e', '#ff8a00', '#ffd400', '#8fe800', '#00d9ff', '#b14dff', '#000000', '#ffffff'];
const TIPS = [3, 7, 14, 30];

const round = (n: number) => Math.round(n * 10) / 10;

/** A smooth line through points, bending at the middle of each pair. */
function toPath(points: Point[], dx = 0, dy = 0): string {
  const at = ([x, y]: Point) => round(x - dx) + ' ' + round(y - dy);
  if (points.length < 3) return 'M' + at(points[0]) + 'L' + at(points.at(-1)!);
  let d = 'M' + at(points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    d += 'Q' + at(a) + ' ' + at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  return d + 'L' + at(points.at(-1)!);
}

export function DrawLayer({ editor, theme, width, height, scale }: { editor: Editor; theme: Theme; width: number; height: number; scale: number }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [ink, setInk] = useState(INKS[0]);
  const [tip, setTip] = useState(TIPS[1]);
  const box = useRef<SVGSVGElement>(null);
  const going = useRef(false);
  const host = document.querySelector('.ed');

  const point = (event: ReactPointerEvent): Point => {
    const rect = box.current!.getBoundingClientRect();
    return [(event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale];
  };

  const done = () => {
    if (strokes.length) {
      const pad = Math.max(...strokes.map((stroke) => stroke.w)) / 2 + 1;
      const xs = strokes.flatMap((stroke) => stroke.points.map(([x]) => x));
      const ys = strokes.flatMap((stroke) => stroke.points.map(([, y]) => y));
      const x = Math.min(...xs) - pad;
      const y = Math.min(...ys) - pad;
      const w = Math.max(8, Math.max(...xs) + pad - x);
      const h = Math.max(8, Math.max(...ys) + pad - y);
      editor.add('drawing', { strokes: strokes.map((stroke) => [stroke.c, stroke.w, toPath(stroke.points, x, y)]), vw: round(w), vh: round(h) }, { exact: { x, y, w, h } });
    }
    editor.set({ drawing: false });
  };

  return (
    <>
      <svg
        ref={box} className="ed-draw" viewBox={'0 0 ' + width + ' ' + height} style={{ width: width * scale, height: height * scale }} aria-label="Draw here"
        onPointerDown={(event) => {
          event.stopPropagation();
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          going.current = true;
          setStrokes([...strokes.slice(-199), { c: ink, w: tip, points: [point(event)] }]);
        }}
        onPointerMove={(event) => {
          if (!going.current) return;
          const next = point(event);
          setStrokes((list) => {
            const last = list.at(-1);
            if (!last) return list;
            const [x, y] = last.points.at(-1)!;
            if (Math.hypot(next[0] - x, next[1] - y) < 2.5 || last.points.length > 1200) return list;
            return [...list.slice(0, -1), { ...last, points: [...last.points, next] }];
          });
        }}
        onPointerUp={() => { going.current = false; }}
        onPointerCancel={() => { going.current = false; }}
      >
        {strokes.map((stroke, i) => <path key={i} d={toPath(stroke.points)} fill="none" stroke={color(stroke.c, theme)} strokeWidth={stroke.w} strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      {host && createPortal(
        <div className="ed-pens" role="toolbar" aria-label="Drawing tools">
          <div>{INKS.map((value) => <button key={value} type="button" aria-label={'Color ' + value.replace('@', '')} aria-pressed={ink === value} style={{ background: color(value, theme) }} onClick={() => setInk(value)} />)}</div>
          <div>
            {TIPS.map((value) => <button key={value} type="button" className="ed-tip" aria-label={value + ' pixel pen'} aria-pressed={tip === value} onClick={() => setTip(value)}><i style={{ width: Math.min(22, value), height: Math.min(22, value) }} /></button>)}
            <button type="button" className="ed-icon" aria-label="Undo the last line" disabled={!strokes.length} onClick={() => setStrokes(strokes.slice(0, -1))}><Undo2 size={19} /></button>
            <button type="button" className="ed-icon" aria-label="Throw the drawing away" onClick={() => editor.set({ drawing: false })}><X size={20} /></button>
            <button type="button" className="ed-btn ed-lime" onClick={done}><Check size={17} aria-hidden="true" />Done</button>
          </div>
        </div>,
        host,
      )}
    </>
  );
}
