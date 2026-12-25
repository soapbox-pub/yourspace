import type { Frame } from '../doc';

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const turn = (x: number, y: number, degrees: number): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/** Resizes a box by dragging one handle, holding the opposite side still even when the box is tilted. */
export function resize(f: Frame, handle: Handle, dx: number, dy: number, keepShape: boolean, min: readonly [number, number]): Frame {
  const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  const [lx, ly] = turn(dx, dy, -(f.r ?? 0));
  let w = Math.max(min[0], f.w + hx * lx);
  let h = Math.max(min[1], f.h + hy * ly);
  if (keepShape) {
    const k = hx && hy ? Math.max(w / f.w, h / f.h) : hx ? w / f.w : h / f.h;
    w = f.w * k;
    h = f.h * k;
  }
  const [sx, sy] = turn(((w - f.w) / 2) * hx, ((h - f.h) / 2) * hy, f.r ?? 0);
  return { ...f, w, h, x: f.x + f.w / 2 + sx - w / 2, y: f.y + f.h / 2 + sy - h / 2 };
}

/** Grows a box about its middle. */
export function scaleBy(f: Frame, k: number): Frame {
  const w = f.w * k;
  const h = f.h * k;
  return { ...f, w, h, x: f.x + (f.w - w) / 2, y: f.y + (f.h - h) / 2 };
}

/** Rotation settles on right angles when it's close to one, and on 15° steps when asked. */
export function settleAngle(degrees: number, steps: boolean): number {
  let r = ((degrees % 360) + 540) % 360 - 180;
  if (steps) r = Math.round(r / 15) * 15;
  else for (const stop of [-180, -90, 0, 90, 180]) if (Math.abs(r - stop) < 4) r = stop;
  return r === -180 ? 180 : r;
}

const CURSORS = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];
const BASE: Record<Handle, number> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };

export const handleCursor = (handle: Handle, r = 0) => CURSORS[Math.round((((BASE[handle] + r) % 180) + 180) / 45) % 4];
