import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Canvas } from './Canvas';
import { SpaceContext, useSpace } from './context';
import { WIDTH, type Device, type Page } from './doc';
import { useMedia } from './parts';
import { backgroundStyle } from './patterns';

/** Boxes at least this wide have room for a page's computer layout. */
const ROOMY = 600;

/** One page of the site drawn inside another: in a pop-up, or in a tab. Most of those are narrow, which suits the page's phone layout. */
export function Inset({ page }: { page: Page }) {
  const outer = useSpace();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const depth = (outer.depth ?? 0) + 1;
  const device: Device = width >= ROOMY ? 'd' : 'm';
  const context = useMemo(() => ({ ...outer, page, device, depth }), [outer, page, device, depth]);
  const picture = useMedia(outer.doc.bg.image);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const fit = () => setWidth(node.clientWidth);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const scale = width / WIDTH[device];
  if (depth > 2) return null;
  return (
    <SpaceContext value={context}>
      <div ref={ref} style={{ position: 'relative', height: Math.max(60, insetHeight(page, device) * scale), overflow: 'hidden', color: 'var(--text)', ...backgroundStyle(outer.doc.bg, picture.src, 0.8) }}>
        {width > 0 && <Canvas page={page} device={device} scale={scale} spread={WIDTH[device]} />}
      </div>
    </SpaceContext>
  );
}

/** A pop-up is only as tall as what's on it, unlike a page, which fills the window. */
function insetHeight(page: Page, device: Device): number {
  return page.els.reduce((max, el) => (el[device].hide ? max : Math.max(max, el[device].y + el[device].h)), 60) + 16;
}
