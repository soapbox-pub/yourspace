import { memo, type CSSProperties, type ReactNode } from 'react';

import { useSpace } from './context';
import { pageHeight, WIDTH, type Device, type El, type Page } from './doc';
import { effectStyle } from './effects';
import { widget } from './widgets';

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
  const drawn = <Effects el={el}>{def.render(el)}</Effects>;
  return el.fx ? <div className={'y-fill y-fx-' + el.fx}>{drawn}</div> : drawn;
});

/** Shadows, flips, blending, and photo adjustments, which work on any element. */
function Effects({ el, children }: { el: El; children: ReactNode }) {
  const { theme } = useSpace();
  const style = effectStyle(el, theme);
  return style ? <div className="y-fill" style={style}>{children}</div> : children;
}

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
