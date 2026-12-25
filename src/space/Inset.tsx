import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Canvas } from './Canvas';
import { SpaceContext, useSpace } from './context';
import { WIDTH, type Page } from './doc';

/** One page of the site drawn inside another: in a pop-up, or in a tab. Uses the page's phone layout, which suits a narrow box. */
export function Inset({ page }: { page: Page }) {
  const outer = useSpace();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const depth = (outer.depth ?? 0) + 1;
  const context = useMemo(() => ({ ...outer, page, device: 'm' as const, depth }), [outer, page, depth]);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const fit = () => setWidth(node.clientWidth);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const scale = width / WIDTH.m;
  if (depth > 2) return null;
  return (
    <SpaceContext value={context}>
      <div ref={ref} style={{ position: 'relative', height: Math.max(60, insetHeight(page) * scale), overflow: 'hidden', color: 'var(--text)' }}>
        {width > 0 && <Canvas page={page} device="m" scale={scale} spread={WIDTH.m} />}
      </div>
    </SpaceContext>
  );
}

/** A pop-up is only as tall as what's on it, unlike a page, which fills the window. */
function insetHeight(page: Page): number {
  return page.els.reduce((max, el) => (el.m.hide ? max : Math.max(max, el.m.y + el.m.h)), 60) + 16;
}
