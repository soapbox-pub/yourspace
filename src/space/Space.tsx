import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { inkOn } from './color';
import { SpaceContext, type SpaceContextValue } from './context';
import { cursorValue } from './cursors';
import { pageHeight, WIDTH, type Device, type El, type Page, type SpaceDoc, type Theme } from './doc';
import { fontStack, loadFont } from './fonts';
import { useMedia } from './parts';
import { backgroundStyle } from './patterns';
import { Weather } from './Weather';
import { widget } from './widgets';

/** Draws a document. The same components draw the published page, the editor's canvas, and theme previews. */

export function themeVars(theme: Theme): CSSProperties {
  const { c } = theme;
  return {
    '--bg': c.bg, '--text': c.text, '--panel': c.panel, '--panel-text': c.panelText, '--head': c.head, '--head-text': c.headText,
    '--accent': c.accent, '--accent2': c.accent2, '--on-accent': inkOn(c.accent), '--link': c.link, '--border': c.border, '--edge': '#0c1130',
    '--title': fontStack(theme.title), '--body': fontStack(theme.body), '--radius': theme.radius + 'px',
  } as CSSProperties;
}

/** Fetches every font a document uses. */
export function useFonts(doc: SpaceDoc) {
  const names = useMemo(() => {
    const found = new Set([doc.theme.title, doc.theme.body]);
    for (const page of doc.pages) {
      for (const el of page.els) if (typeof el.p.f === 'string' && el.p.f && el.p.f[0] !== '@') found.add(el.p.f);
    }
    return [...found].sort().join('|');
  }, [doc]);
  useEffect(() => {
    names.split('|').forEach((name) => void loadFont(name));
  }, [names]);
}

/** One element's box. `spread` is how wide the window is in canvas pixels, for elements that stretch across it. */
export function placement(el: El, device: Device, spread: number): CSSProperties {
  const f = el[device];
  const bleed = el.p.bleed === true;
  return {
    left: bleed ? (WIDTH[device] - spread) / 2 : f.x,
    top: f.y,
    width: bleed ? spread : f.w,
    height: el.type === 'text' ? 'auto' : f.h,
    minHeight: el.type === 'text' ? f.h : undefined,
    transform: f.r ? 'rotate(' + f.r + 'deg)' : undefined,
    opacity: el.op,
  };
}

export const Inside = memo(function Inside({ el }: { el: El }): ReactNode {
  const def = widget(el.type);
  if (!def) return null;
  return el.fx ? <div className={'y-fill y-fx-' + el.fx}>{def.render(el)}</div> : def.render(el);
});

export function Canvas({ page, device, scale, spread, children }: { page: Page; device: Device; scale: number; spread: number; children?: ReactNode }) {
  return (
    <div className="y-canvas" style={{ width: WIDTH[device], height: pageHeight(page, device), transform: 'scale(' + scale + ')' }}>
      {page.els.map((el) => el[device].hide ? null : (
        <div key={el.id} data-el={el.id} className="y-el" style={placement(el, device, spread)}><Inside el={el} /></div>
      ))}
      {children}
    </div>
  );
}

export function Backdrop({ doc, className, style, zoom }: { doc: SpaceDoc; className?: string; style?: CSSProperties; zoom?: number }) {
  const media = useMedia(doc.bg.image);
  return <div className={className} aria-hidden="true" style={{ ...backgroundStyle(doc.bg, media.src, zoom), ...style }} />;
}

/** Phones, and windows about that size, get the phone layout. */
const PHONE = 700;

export interface SpaceViewProps {
  doc: SpaceDoc;
  owner?: string;
  slug: string;
  go: (slug: string) => void;
  standalone?: boolean;
  assetUrls?: SpaceContextValue['assetUrls'];
  /** Draws this layout whatever the width. */
  device?: Device;
  minHeight?: string;
}

const NO_URLS = () => [];

/** A whole page, live. */
export function SpaceView({ doc, owner, slug, go, standalone = false, assetUrls = NO_URLS, device: fixed, minHeight = '100dvh' }: SpaceViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useFonts(doc);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const fit = () => setWidth(node.clientWidth);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const page = doc.pages.find((item) => item.slug === slug) ?? doc.pages[0];
  const device: Device = fixed ?? (width && width < PHONE ? 'm' : 'd');
  const scale = device === 'm' ? width / WIDTH.m : Math.min(1, width / WIDTH.d);
  const context = useMemo<SpaceContextValue>(
    () => ({ owner, mode: 'view', device, doc, theme: doc.theme, page, standalone, assetUrls, go }),
    [owner, device, doc, page, standalone, assetUrls, go],
  );

  return (
    <SpaceContext value={context}>
      <div ref={ref} className="y-root y-vars" style={{ ...themeVars(doc.theme), minHeight, overflowX: 'clip', cursor: cursorValue(doc.cursor) }}>
        <Backdrop doc={doc} style={{ position: doc.bg.fixed ? 'fixed' : 'absolute', inset: 0, zIndex: 0 }} />
        {width > 0 && (
          <main style={{ position: 'relative', zIndex: 1, height: pageHeight(page, device) * scale, width: WIDTH[device] * scale, margin: '0 auto' }}>
            <Canvas key={page.id} page={page} device={device} scale={scale} spread={width / scale} />
          </main>
        )}
        <Weather kind={doc.weather} trail={doc.trail} />
      </div>
    </SpaceContext>
  );
}

/** A small still of a page, with sample people in it. */
export function Thumb({ doc, device = 'd', height, className }: { doc: SpaceDoc; device?: Device; height: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [near, setNear] = useState(false);
  useLayoutEffect(() => {
    if (ref.current) setWidth(ref.current.clientWidth);
  }, []);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNear(true);
        setWidth(node.clientWidth);
        watch.disconnect();
      }
    }, { rootMargin: '300px' });
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const page = doc.pages[0];
  const scale = width / WIDTH[device];
  const context = useMemo<SpaceContextValue>(
    () => ({ mode: 'thumb', device, doc, theme: doc.theme, page, standalone: false, assetUrls: NO_URLS, go: () => {} }),
    [device, doc, page],
  );
  return (
    <div ref={ref} className={className} style={{ height, position: 'relative', overflow: 'hidden', background: doc.bg.color }} inert aria-hidden="true">
      {near && width > 0 && <Still doc={doc} context={context} scale={scale} />}
    </div>
  );
}

function Still({ doc, context, scale }: { doc: SpaceDoc; context: SpaceContextValue; scale: number }) {
  useFonts(doc);
  return (
    <SpaceContext value={context}>
      <div className="y-root y-vars y-thumb" style={{ ...themeVars(doc.theme), position: 'absolute', inset: 0 }}>
        <Backdrop doc={doc} zoom={scale} style={{ position: 'absolute', inset: 0 }} />
        <Canvas page={context.page} device={context.device} scale={scale} spread={WIDTH[context.device]} />
      </div>
    </SpaceContext>
  );
}
