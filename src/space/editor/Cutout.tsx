import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Eraser, Undo2, WandSparkles } from 'lucide-react';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

import { addAsset } from '../assets';
import { useMedia } from '../parts';
import { Range } from './fields';

/**
 * Cuts the background out of a picture, in the browser.
 *
 * The wand clears the patch of similar color under a tap; the eraser rubs out
 * what's left. Saving makes a new picture, so the original is never touched.
 */

const MOST = 1200;

/** Clears every connected pixel close in color to the one tapped. */
function wand(image: ImageData, x: number, y: number, reach: number) {
  const { data, width, height } = image;
  const start = (y * width + x) * 4;
  if (!data[start + 3]) return;
  const [r, g, b] = [data[start], data[start + 1], data[start + 2]];
  const limit = reach * reach * 3;
  const near = (at: number) => data[at + 3] > 0 && (data[at] - r) ** 2 + (data[at + 1] - g) ** 2 + (data[at + 2] - b) ** 2 <= limit;
  const seen = new Uint8Array(width * height);
  const queue = [y * width + x];
  seen[queue[0]] = 1;
  while (queue.length) {
    const spot = queue.pop()!;
    data[spot * 4 + 3] = 0;
    const px = spot % width;
    for (const next of [px > 0 ? spot - 1 : -1, px < width - 1 ? spot + 1 : -1, spot - width, spot + width]) {
      if (next < 0 || next >= width * height || seen[next]) continue;
      seen[next] = 1;
      if (near(next * 4)) queue.push(next);
      // The rim of what's left is half cleared, so the edge isn't jagged.
      else if (data[next * 4 + 3] > 140) data[next * 4 + 3] = 140;
    }
  }
}

/** The part of the picture with anything in it. */
function contents(image: ImageData) {
  const { data, width, height } = image;
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 16) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  return right < 0 ? null : { left, top, w: right - left + 1, h: bottom - top + 1 };
}

export function Cutout({ src, onSave, onClose }: { src: string; onSave: (ref: string, ratio: number) => void; onClose: () => void }) {
  const media = useMedia(src);
  const canvas = useRef<HTMLCanvasElement>(null);
  const past = useRef<ImageData[]>([]);
  const rubbing = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<'wand' | 'eraser'>('wand');
  const [reach, setReach] = useState(28);
  const [size, setSize] = useState(24);
  const [state, setState] = useState<{ ready?: boolean; error?: string; steps: number; busy?: boolean }>({ steps: 0 });

  useEffect(() => {
    if (!media.src) return;
    let live = true;
    // Read as data rather than drawn from the address, which would lock the canvas.
    fetch(media.src)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error())))
      .then((blob) => createImageBitmap(blob))
      .then((bitmap) => {
        const node = canvas.current;
        if (!live || !node) return;
        const k = Math.min(1, MOST / Math.max(bitmap.width, bitmap.height));
        node.width = Math.round(bitmap.width * k);
        node.height = Math.round(bitmap.height * k);
        node.getContext('2d', { willReadFrequently: true })?.drawImage(bitmap, 0, 0, node.width, node.height);
        setState({ ready: true, steps: 0 });
      })
      .catch(() => live && setState({ steps: 0, error: 'This picture’s website doesn’t allow edits. Save the picture and add it as a file instead.' }));
    return () => { live = false; };
  }, [media.src]);

  const pen = () => canvas.current?.getContext('2d', { willReadFrequently: true });
  const remember = () => {
    const node = canvas.current;
    const image = pen()?.getImageData(0, 0, node!.width, node!.height);
    if (!image) return;
    past.current = [...past.current.slice(-14), image];
    setState((now) => ({ ...now, steps: past.current.length }));
  };
  const undo = useCallback(() => {
    const image = past.current.pop();
    if (image) canvas.current?.getContext('2d')?.putImageData(image, 0, 0);
    setState((now) => ({ ...now, steps: past.current.length }));
  }, []);

  const at = (event: ReactPointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const k = canvas.current!.width / box.width;
    return { x: Math.floor((event.clientX - box.left) * k), y: Math.floor((event.clientY - box.top) * k), k };
  };
  const rub = (from: { x: number; y: number }, to: { x: number; y: number }, width: number) => {
    const ctx = pen();
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y + 0.01);
    ctx.stroke();
    ctx.restore();
  };

  const down = (event: ReactPointerEvent) => {
    if (!state.ready || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const spot = at(event);
    remember();
    if (tool === 'eraser') {
      rubbing.current = spot;
      rub(spot, spot, size * spot.k);
      return;
    }
    const node = canvas.current!;
    const ctx = pen()!;
    const image = ctx.getImageData(0, 0, node.width, node.height);
    wand(image, Math.min(node.width - 1, Math.max(0, spot.x)), Math.min(node.height - 1, Math.max(0, spot.y)), reach);
    ctx.putImageData(image, 0, 0);
  };

  const save = async () => {
    const node = canvas.current!;
    const box = contents(pen()!.getImageData(0, 0, node.width, node.height));
    if (!box) {
      setState((now) => ({ ...now, error: 'There’s nothing left of the picture. Undo a step first.' }));
      return;
    }
    setState((now) => ({ ...now, busy: true, error: undefined }));
    const out = document.createElement('canvas');
    out.width = box.w;
    out.height = box.h;
    out.getContext('2d')?.drawImage(node, box.left, box.top, box.w, box.h, 0, 0, box.w, box.h);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const asset = await addAsset(new File([blob], 'cutout.png', { type: 'image/png' }));
    onSave(asset.ref, box.w / box.h);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="ed-dialog ed-cutout max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
        <DialogTitle>Cut out the background</DialogTitle>
        <DialogDescription>{tool === 'wand' ? 'Tap the background to clear that color. Tap again on whatever’s left.' : 'Rub over anything you want gone.'}</DialogDescription>
        <div className="ed-two">
          <button type="button" className="ed-btn" aria-pressed={tool === 'wand'} onClick={() => setTool('wand')}><WandSparkles size={16} aria-hidden="true" />Wand</button>
          <button type="button" className="ed-btn" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}><Eraser size={16} aria-hidden="true" />Eraser</button>
        </div>
        <div className="ed-checks">
          <canvas
            ref={canvas} onPointerDown={down}
            onPointerMove={(event) => { if (!rubbing.current) return; const spot = at(event); rub(rubbing.current, spot, size * spot.k); rubbing.current = spot; }}
            onPointerUp={() => { rubbing.current = null; }} onPointerCancel={() => { rubbing.current = null; }}
          />
          {!state.ready && !state.error && <p>Opening the picture…</p>}
        </div>
        {tool === 'wand' ? <Range label="How much" value={reach} min={5} max={110} step={1} set={setReach} /> : <Range label="Eraser size" value={size} min={4} max={90} step={1} set={setSize} />}
        {state.error && <p className="ed-error" role="alert">{state.error}</p>}
        <div className="ed-two">
          <button type="button" className="ed-btn" disabled={!state.steps} onClick={undo}><Undo2 size={16} aria-hidden="true" />Undo</button>
          <button type="button" className="ed-btn ed-lime" disabled={!state.ready || !state.steps || state.busy} onClick={() => void save()}>{state.busy ? 'Saving…' : 'Use the cutout'}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
