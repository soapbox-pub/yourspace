import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, ArrowDown, ArrowUp, BringToFront,
  ChevronDown, ChevronUp, Copy, Eye, EyeOff, Lock, LockOpen, Plus, Search, SendToBack, Trash2, WandSparkles,
} from 'lucide-react';
import { useNostr } from '@nostrify/react';
import { useQuery } from '@tanstack/react-query';

import { useGifSearch } from '@/hooks/useGifSearch';
import { gifUrl } from '@/lib/gifcities';

import { contrast, inkOn, shade } from '../color';
import { cursorPresets } from '../cursors';
import { MOTIONS, num, PANELS, str, WEATHERS, type El, type Props, type SpaceDoc, type Theme } from '../doc';
import { TILES, backgroundStyle } from '../patterns';
import { STICKERS } from '../stickers';
import { TEMPLATES, templateDoc, type Template } from '../templates';
import { themeFromDitto, THEMES, type ThemePreset } from '../themes';
import { Thumb } from '../Space';
import { backgroundPresets } from '../wallpapers';
import { fieldsOf, widget, WIDGETS } from '../widgets';
import { LOOKS, type WidgetDef } from '../widgets/types';
import { ColorField, FieldControl, FileButton, FontField, Range, Row, Toggle } from './fields';
import { useEditor, usePage, type Editor } from './store';
import './editor.css';

/* ---- adding things ---- */

export interface NewThing {
  type: string;
  p?: Props;
  size?: [number, number];
}

/** Starts dragging something new out of a panel. A plain click or tap adds it instead. */
export type Grab = (thing: NewThing, event: ReactPointerEvent) => void;

const SHELVES = [
  { id: 'social', label: 'Social' }, { id: 'basics', label: 'Basics' }, { id: 'fun', label: 'Fun' }, { id: 'stickers', label: 'Stickers' }, { id: 'gifs', label: 'GIFs' },
] as const;

export function AddPanel({ grab, editor, onAdd }: { grab: Grab; editor: Editor; onAdd: (thing: NewThing) => void }) {
  const [shelf, setShelf] = useState<(typeof SHELVES)[number]['id']>('social');
  return (
    <>
      <div className="ed-chips" role="tablist" aria-label="Kinds of things to add">
        {SHELVES.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={shelf === id} onClick={() => setShelf(id)}>{label}</button>)}
      </div>
      {shelf === 'basics' && <TextStarters grab={grab} onAdd={onAdd} />}
      {(shelf === 'social' || shelf === 'basics' || shelf === 'fun') && (
        <div className="ed-cards">
          {WIDGETS.filter((def) => def.shelf === shelf && def.type !== 'text').map((def) => <WidgetCard key={def.type} def={def} grab={grab} editor={editor} onAdd={onAdd} />)}
        </div>
      )}
      {shelf === 'stickers' && (
        <div className="ed-stickers">
          {STICKERS.map(({ id, label, Art, color, tall }) => (
            <button key={id} type="button" title={label} aria-label={label} onPointerDown={(event) => grab({ type: 'sticker', p: { id }, size: [110, 110 * (tall ?? 1)] }, event)} onClick={(event) => event.detail === 0 && onAdd({ type: 'sticker', p: { id }, size: [110, 110 * (tall ?? 1)] })}><Art color={color} /></button>
          ))}
        </div>
      )}
      {shelf === 'gifs' && <GifShelf grab={grab} onAdd={onAdd} />}
    </>
  );
}

const STARTERS: { label: string; style: React.CSSProperties; thing: NewThing }[] = [
  { label: 'Big title', style: { fontSize: 24, fontWeight: 800 }, thing: { type: 'text', p: { t: 'BIG TITLE', z: 64, f: '@title', a: 'center' }, size: [520, 74] } },
  { label: 'Heading', style: { fontSize: 18, fontWeight: 700 }, thing: { type: 'text', p: { t: 'a heading', z: 32, f: '@title' }, size: [360, 40] } },
  { label: 'Paragraph', style: { fontSize: 14 }, thing: { type: 'text', p: { t: 'Type a paragraph here. Say something about your day.', z: 16 }, size: [320, 50] } },
  { label: 'Word art', style: { fontSize: 20, fontWeight: 800, color: '#b14dff', transform: 'skewY(-4deg)' }, thing: { type: 'text', p: { t: 'Word Art', z: 72, f: 'Anton', art: 'rainbow', a: 'center' }, size: [420, 84] } },
];

function TextStarters({ grab, onAdd }: { grab: Grab; onAdd: (thing: NewThing) => void }) {
  return (
    <div className="ed-starters">
      {STARTERS.map(({ label, style, thing }) => <button key={label} type="button" style={style} onPointerDown={(event) => grab(thing, event)} onClick={(event) => event.detail === 0 && onAdd(thing)}>{label}</button>)}
    </div>
  );
}

function WidgetCard({ def, grab, onAdd }: { def: WidgetDef; grab: Grab; editor: Editor; onAdd: (thing: NewThing) => void }) {
  const theme = THEMES[2];
  const doc = useMemo<SpaceDoc>(() => {
    const [w, h] = def.size;
    const x = (960 - w * 1.0) / 2;
    const f = { x, y: 0, w, h };
    return {
      v: 1, title: '', description: '', updated: 0, theme: theme.theme, bg: { ...theme.bg, pattern: 'none' }, weather: 'none', cursor: '', trail: false,
      pages: [{ id: 'one', slug: '', title: 'Home', auto: null, els: [{ id: def.type, type: def.type, p: def.type === 'image' ? { ...def.p, src: '/crew/cat.svg' } : def.p, d: f, m: f }] }, ...(def.type === 'nav' ? [{ id: 'two', slug: 'pics', title: 'Pics', auto: null, els: [] }, { id: 'three', slug: 'blog', title: 'Blog', auto: null, els: [] }] : [])],
    };
  }, [def, theme]);
  return (
    // The preview has buttons of its own in it, so the card's button lies over the top.
    <div className="ed-card">
      <WidgetPicture doc={doc} def={def} />
      <b>{def.label}</b>
      <small>{def.hint}</small>
      <button type="button" className="ed-cover" aria-label={'Add ' + def.label} onPointerDown={(event) => grab({ type: def.type }, event)} onClick={(event) => event.detail === 0 && onAdd({ type: def.type })} />
    </div>
  );
}

/** The widget itself, shrunk to fit its card. */
function WidgetPicture({ doc, def }: { doc: SpaceDoc; def: WidgetDef }) {
  const [w, h] = def.size;
  const k = Math.min(132 / w, 84 / h, 0.62);
  return (
    <span className="ed-card-pic">
      <span style={{ position: 'absolute', left: '50%', top: '50%', width: 960 * k, height: h * k, transform: 'translate(-50%, -50%)' }}>
        <Thumb doc={doc} height={h * k} />
      </span>
    </span>
  );
}

const GIF_IDEAS = ['under construction', 'email', 'welcome', 'fire', 'dancing', 'cat', 'star', 'heart', 'skull', 'new', 'alien', 'rainbow'];

function GifShelf({ grab, onAdd }: { grab: Grab; onAdd: (thing: NewThing) => void }) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('under construction');
  const [shown, setShown] = useState(24);
  const gifs = useGifSearch(query);
  useEffect(() => {
    if (!text.trim()) return;
    const timer = setTimeout(() => { setQuery(text.trim()); setShown(24); }, 500);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <>
      <label className="ed-search"><Search size={16} aria-hidden="true" /><input value={text} placeholder="Search old GeoCities GIFs" aria-label="Search GIFs" onChange={(event) => setText(event.target.value)} /></label>
      <div className="ed-chips">{GIF_IDEAS.map((idea) => <button key={idea} type="button" aria-selected={query === idea} onClick={() => { setText(''); setQuery(idea); setShown(24); }}>{idea}</button>)}</div>
      {gifs.isPending && <p className="ed-hint">Digging through the archive. The first search takes a few seconds.</p>}
      {gifs.error && <p className="ed-error">The GIF archive isn’t answering. Try again in a minute.</p>}
      {gifs.data?.length === 0 && <p className="ed-hint">No GIFs for “{query}.”</p>}
      <div className="ed-gifs">
        {gifs.data?.slice(0, shown).map((gif) => {
          const k = Math.min(1, 300 / Math.max(gif.width || 100, 1));
          const thing: NewThing = { type: 'gif', p: { src: gifUrl(gif.checksum), alt: gif.text.slice(0, 80) }, size: [(gif.width || 100) * k, (gif.height || 100) * k] };
          return <button key={gif.checksum} type="button" aria-label={gif.text || 'GIF'} onPointerDown={(event) => grab(thing, event)} onClick={(event) => event.detail === 0 && onAdd(thing)}><img src={gif.url} alt="" loading="lazy" draggable={false} /></button>;
        })}
      </div>
      {(gifs.data?.length ?? 0) > shown && <button type="button" className="ed-btn" onClick={() => setShown(shown + 36)}>Show more GIFs</button>}
      <p className="ed-hint">From GifCities, the Internet Archive’s GeoCities collection.</p>
    </>
  );
}

/* ---- themes and layouts ---- */

function swatchDoc(preset: ThemePreset): React.CSSProperties {
  return { ...backgroundStyle(preset.bg, undefined, 0.5), borderRadius: 8 };
}

export function ThemeCard({ preset, on, pick }: { preset: ThemePreset; on: boolean; pick: () => void }) {
  const { c, title } = preset.theme;
  return (
    <button type="button" className="ed-theme" aria-pressed={on} onClick={pick} style={swatchDoc(preset)}>
      <span style={{ background: c.panel, color: c.panelText, borderColor: c.border, borderRadius: Math.min(preset.theme.radius, 10) }}>
        <b style={{ background: c.head, color: c.headText, fontFamily: '"' + title + '", sans-serif' }}>{preset.theme.name}</b>
        <i><u style={{ background: c.accent }} /><u style={{ background: c.accent2 }} /><u style={{ background: c.link }} /></i>
      </span>
    </button>
  );
}

function useDittoTheme(owner?: string) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', owner, 'ditto-theme'],
    queryFn: async ({ signal }) => {
      const [event] = await nostr.query([{ kinds: [16767], authors: [owner!], limit: 1 }], { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]) });
      return event ? themeFromDitto(event) : null;
    },
    enabled: !!owner,
    staleTime: 5 * 60_000,
  });
}

export function ThemePanel({ editor, owner, onLayouts }: { editor: Editor; owner?: string; onLayouts: () => void }) {
  const theme = useEditor(editor, (state) => state.doc.theme);
  const ditto = useDittoTheme(owner);
  const edit = (patch: Partial<Theme>, key: string) => editor.doc({ theme: { ...theme, ...patch, id: 'custom', name: 'Custom' } }, 'theme-' + key);
  const paint = (key: keyof Theme['c']) => (value: string) => edit({ c: { ...theme.c, [key]: value } }, key);
  const colors: [keyof Theme['c'], string][] = [
    ['text', 'Page text'], ['accent', 'Accent'], ['accent2', 'Second accent'], ['head', 'Title bars'], ['headText', 'Title bar text'],
    ['panel', 'Boxes'], ['panelText', 'Box text'], ['link', 'Links'], ['border', 'Borders'],
  ];
  return (
    <>
      <button type="button" className="ed-btn ed-wide" onClick={onLayouts}>Swap the whole page for a layout</button>
      <p className="ed-hint">Themes change colors, fonts, and the background. Everything on the page stays where you put it.</p>
      <div className="ed-themes">
        {ditto.data && <ThemeCard preset={ditto.data} on={theme.id === 'ditto'} pick={() => editor.theme(ditto.data!)} />}
        {THEMES.map((preset) => <ThemeCard key={preset.theme.id} preset={preset} on={theme.id === preset.theme.id} pick={() => editor.theme(preset)} />)}
      </div>
      <h3>Make your own theme</h3>
      <FontField label="Title font" value={theme.title} theme={theme} plain set={(title) => edit({ title }, 'title')} />
      <FontField label="Body font" value={theme.body} theme={theme} plain set={(body) => edit({ body }, 'body')} />
      <Row label="Box style" htmlFor="ed-look">
        <select id="ed-look" className="ed-input" value={theme.panel} onChange={(event) => edit({ panel: event.target.value }, 'panel')}>
          {PANELS.map((id) => <option key={id} value={id}>{LOOKS.find(([key]) => key === id)?.[1]}</option>)}
        </select>
      </Row>
      <Range label="Corner rounding" value={theme.radius} min={0} max={32} step={1} set={(radius) => edit({ radius }, 'radius')} />
      {colors.map(([key, label]) => <ColorField key={key} label={label} value={theme.c[key]} theme={theme} plain set={paint(key)} />)}
    </>
  );
}

export function LayoutGallery({ pick, phone }: { pick: (template: Template | null) => void; phone: boolean }) {
  return (
    <div className="ed-layouts">
      <button type="button" className="ed-layout ed-blank" onClick={() => pick(null)}>
        <span><Plus size={34} aria-hidden="true" /></span><b>Blank page</b><small>Start from nothing</small>
      </button>
      {TEMPLATES.map((template) => <LayoutCard key={template.id} template={template} pick={() => pick(template)} height={phone ? 190 : 240} />)}
    </div>
  );
}

export function LayoutCard({ template, pick, height }: { template: Template; pick: () => void; height: number }) {
  const doc = useMemo(() => templateDoc(template), [template]);
  return (
    <div className="ed-layout">
      <Thumb doc={doc} height={height} className="ed-layout-pic" />
      <b>{template.name}</b><small>{template.line}</small>
      <button type="button" className="ed-cover" aria-label={'Use the ' + template.name + ' layout'} onClick={pick} />
    </div>
  );
}

/* ---- background and effects ---- */

const WEATHER_NAMES: Record<string, string> = { none: 'Nothing', snow: 'Snow', hearts: 'Hearts', stars: 'Stars', petals: 'Petals', bubbles: 'Bubbles', bats: 'Bats', confetti: 'Confetti' };

export function BackgroundPanel({ editor }: { editor: Editor }) {
  const doc = useEditor(editor, (state) => state.doc);
  const { bg, theme } = doc;
  // A pattern drawn in nearly the page's own colour is invisible at this size.
  const ink = contrast(bg.color, bg.color2) > 1.5 ? bg.color2 : shade(bg.color, inkOn(bg.color) === '#ffffff' ? 0.35 : -0.25);
  const edit = (patch: Partial<SpaceDoc['bg']>, key = '') => editor.doc({ bg: { ...bg, ...patch } }, key && 'bg-' + key);
  return (
    <>
      <ColorField label="Background color" value={bg.color} theme={theme} plain set={(color) => editor.doc({ bg: { ...bg, color }, theme: { ...theme, c: { ...theme.c, bg: color } } }, 'bg-color')} />
      <h3>Patterns</h3>
      <div className="ed-tiles">
        <button type="button" aria-pressed={bg.pattern === 'none'} onClick={() => edit({ pattern: 'none' })}>None</button>
        {TILES.map((tile) => (
          <button key={tile.id} type="button" title={tile.label} aria-label={tile.label} aria-pressed={bg.pattern === tile.id} onClick={() => edit({ pattern: tile.id, color2: bg.pattern === 'none' ? ink : bg.color2 })} style={backgroundStyle({ ...bg, color2: ink, pattern: tile.id, image: '', scale: 0.6 })} />
        ))}
      </div>
      {bg.pattern !== 'none' && (
        <>
          <ColorField label="Pattern color" value={bg.color2} theme={theme} plain set={(color2) => edit({ color2 }, 'color2')} />
          <Range label="Pattern size" value={bg.scale} min={0.4} max={3} step={0.1} set={(scale) => edit({ scale }, 'scale')} />
        </>
      )}
      <h3>Pictures</h3>
      <FileButton accept="image/*" label="Use your own picture" onAdd={(asset) => edit({ image: asset.ref, fit: asset.width < 500 ? 'tile' : 'cover' })} />
      <div className="ed-tiles ed-photos">
        <button type="button" aria-pressed={!bg.image} onClick={() => edit({ image: '' })}>None</button>
        {backgroundPresets.map((preset) => (
          <button key={preset.id} type="button" title={preset.label} aria-label={preset.label} aria-pressed={bg.image === preset.url} onClick={() => edit({ image: preset.url, color: preset.color, pattern: 'none', fit: preset.tile ? 'tile' : 'cover' })}>
            <img src={preset.url} alt="" loading="lazy" draggable={false} />
          </button>
        ))}
      </div>
      {bg.image && <Toggle label="Repeat like wallpaper" on={bg.fit === 'tile'} set={(on) => edit({ fit: on ? 'tile' : 'cover' })} />}
      <Toggle label="Background stays put while the page scrolls" on={bg.fixed} set={(fixed) => edit({ fixed })} />
      <h3>Falling down the page</h3>
      <div className="ed-chips ed-wrap">
        {WEATHERS.map((id) => <button key={id} type="button" aria-pressed={doc.weather === id} onClick={() => editor.doc({ weather: id })}>{WEATHER_NAMES[id]}</button>)}
      </div>
      <h3>Mouse pointer</h3>
      <div className="ed-tiles ed-cursors">
        <button type="button" aria-pressed={!doc.cursor} onClick={() => editor.doc({ cursor: '' })}>None</button>
        {cursorPresets.map((preset) => (
          <button key={preset.id} type="button" title={preset.label} aria-label={preset.label} aria-pressed={doc.cursor === preset.id} onClick={() => editor.doc({ cursor: preset.id })}><img src={gifUrl(preset.checksum)} alt="" /></button>
        ))}
      </div>
      <Toggle label="Sparkles follow the pointer" on={doc.trail} set={(trail) => editor.doc({ trail })} />
    </>
  );
}

/* ---- pages and layers ---- */

export function PagesPanel({ editor }: { editor: Editor }) {
  const { doc, pageId } = useEditor(editor, (state) => state);
  const [title, setTitle] = useState('');
  return (
    <>
      <ul className="ed-pages">
        {doc.pages.map((page, i) => (
          <li key={page.id} className={page.id === pageId ? 'ed-here' : undefined}>
            <button type="button" className="ed-open" aria-pressed={page.id === pageId} onClick={() => editor.openPage(page.id)}>{page.id === pageId ? 'Editing' : 'Open'}</button>
            <input className="ed-input" value={page.title} aria-label="Page name" onChange={(event) => editor.renamePage(page.id, event.target.value)} />
            {i > 0 && (
              <>
                <button type="button" className="ed-icon" disabled={i === 1} aria-label={'Move ' + page.title + ' up'} onClick={() => editor.movePage(page.id, -1)}><ArrowUp size={16} /></button>
                <button type="button" className="ed-icon" disabled={i === doc.pages.length - 1} aria-label={'Move ' + page.title + ' down'} onClick={() => editor.movePage(page.id, 1)}><ArrowDown size={16} /></button>
                <button type="button" className="ed-icon" aria-label={'Delete ' + page.title} onClick={() => editor.removePage(page.id)}><Trash2 size={16} /></button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="ed-newpage" onSubmit={(event) => { event.preventDefault(); editor.addPage(title); setTitle(''); }}>
        <input className="ed-input" value={title} placeholder="Name a new page" aria-label="New page name" onChange={(event) => setTitle(event.target.value)} />
        <button type="submit" className="ed-btn"><Plus size={16} aria-hidden="true" />Add</button>
      </form>
      <button type="button" className="ed-btn ed-wide" onClick={() => editor.addPage(title || 'Copy of ' + (doc.pages.find((page) => page.id === pageId)?.title ?? 'page'), true)}><Copy size={16} aria-hidden="true" />Copy the page you’re on</button>
      <p className="ed-hint">The Page menu widget lists these for visitors. Every page shares one theme.</p>
    </>
  );
}

export const nameOf = (el: El) => {
  const def = widget(el.type);
  const words = el.type === 'text' || el.type === 'button' ? str(el.p.t) : el.type === 'sticker' ? STICKERS.find((item) => item.id === el.p.id)?.label : str(el.p.title);
  return (words || def?.label || el.type).replaceAll('{name}’s', 'your').replaceAll('{name}', 'you').replace(/\s+/g, ' ').slice(0, 40);
};

export function LayersPanel({ editor }: { editor: Editor }) {
  const page = usePage(editor);
  const { sel, device } = useEditor(editor, (state) => state);
  const [drag, setDrag] = useState<{ id: string; to: number } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  // Front of the page at the top of the list.
  const els = [...page.els].reverse();
  if (!els.length) return <p className="ed-hint">Nothing on this page yet.</p>;
  return (
    <ul className="ed-layers" ref={list}>
      {els.map((el, i) => (
        <li key={el.id} className={(sel.includes(el.id) ? 'ed-here' : '') + (drag && drag.to === i ? ' ed-drop' : '')}>
          <span
            className="ed-grip" aria-hidden="true"
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDrag({ id: el.id, to: i }); }}
            onPointerMove={(event) => {
              if (!drag || !list.current) return;
              const rows = [...list.current.children].map((row) => row.getBoundingClientRect());
              const to = rows.findIndex((row) => event.clientY < row.bottom);
              setDrag({ ...drag, to: to === -1 ? rows.length - 1 : to });
            }}
            onPointerUp={() => { if (drag) editor.restack(drag.id, els.length - 1 - drag.to); setDrag(null); }}
            onPointerCancel={() => setDrag(null)}
          >⠿</span>
          <button type="button" className="ed-open" onClick={() => { editor.select([el.id]); editor.reveal(el.id); }}><small>{widget(el.type)?.label ?? el.type}</small>{nameOf(el)}</button>
          <button type="button" className="ed-icon" aria-label={(el.lock ? 'Unlock ' : 'Lock ') + nameOf(el)} aria-pressed={!!el.lock} onClick={() => editor.patch([el.id], { lock: !el.lock || undefined })}>{el.lock ? <Lock size={16} /> : <LockOpen size={16} />}</button>
          <button type="button" className="ed-icon" aria-label={(el[device].hide ? 'Show ' : 'Hide ') + nameOf(el)} aria-pressed={!!el[device].hide} onClick={() => editor.hide([el.id], !el[device].hide)}>{el[device].hide ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        </li>
      ))}
    </ul>
  );
}

/* ---- the selected thing ---- */

const MOTION_NAMES: Record<string, string> = { none: 'Still', float: 'Float', wiggle: 'Wiggle', pulse: 'Pulse', spin: 'Spin', bounce: 'Bounce', swing: 'Swing', blink: 'Blink' };

export function Inspector({ editor, part }: { editor: Editor; part?: 'content' | 'style' | 'arrange' }) {
  const page = usePage(editor);
  const { sel, doc, device } = useEditor(editor, (state) => state);
  const [mine, setMine] = useState<'content' | 'style' | 'arrange'>('content');
  const els = page.els.filter((el) => sel.includes(el.id));
  if (!els.length) return null;
  const [el] = els;
  const alone = els.length === 1;
  const def = widget(el.type);
  const fields = alone && def ? fieldsOf(def).filter((field) => !field.when || field.when(el.p)) : [];
  const tabs = (['content', 'style', 'arrange'] as const).filter((id) => (id === 'content' ? fields.some((field) => !field.style) : id === 'style' ? alone : true));
  const tab = part ?? (tabs.includes(mine) ? mine : tabs[0]);
  const ids = els.map((item) => item.id);
  const locked = els.every((item) => item.lock);

  return (
    <>
      {!part && (
        <>
          <h2>{alone ? def?.label ?? 'Unknown widget' : els.length + ' things'}</h2>
          <div className="ed-chips" role="tablist">
            {tabs.map((id) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setMine(id)}>{id === 'content' ? 'Content' : id === 'style' ? 'Style' : 'Arrange'}</button>)}
          </div>
        </>
      )}
      {(tab === 'content' || tab === 'style') && fields.filter((field) => !!field.style === (tab === 'style')).map((field) => (
        <FieldControl key={el.id + field.k} field={field} p={el.p} theme={doc.theme} set={(patch, key) => editor.props([el.id], patch, el.id + key)} />
      ))}
      {tab === 'style' && (
        <>
          <Range label="See-through" value={Math.round((1 - (el.op ?? 1)) * 100)} min={0} max={90} step={5} set={(value) => editor.patch(ids, { op: value ? 1 - value / 100 : undefined }, 'op' + el.id)} />
          <Row label="Movement" stack>
            <div className="ed-chips ed-wrap">
              {MOTIONS.map((id) => <button key={id} type="button" aria-pressed={(el.fx ?? 'none') === id} onClick={() => editor.patch(ids, { fx: id === 'none' ? undefined : id })}>{MOTION_NAMES[id]}</button>)}
            </div>
          </Row>
        </>
      )}
      {tab === 'arrange' && (
        <>
          <Row label="Line up" stack>
            <div className="ed-icons">
              <button type="button" className="ed-icon" aria-label="Align left" onClick={() => editor.align('left')}><AlignStartVertical size={18} /></button>
              <button type="button" className="ed-icon" aria-label="Center across" onClick={() => editor.align('center')}><AlignCenterVertical size={18} /></button>
              <button type="button" className="ed-icon" aria-label="Align right" onClick={() => editor.align('right')}><AlignEndVertical size={18} /></button>
              {!alone && (
                <>
                  <button type="button" className="ed-icon" aria-label="Align tops" onClick={() => editor.align('top')}><AlignStartHorizontal size={18} /></button>
                  <button type="button" className="ed-icon" aria-label="Align middles" onClick={() => editor.align('middle')}><AlignCenterHorizontal size={18} /></button>
                  <button type="button" className="ed-icon" aria-label="Align bottoms" onClick={() => editor.align('bottom')}><AlignEndHorizontal size={18} /></button>
                </>
              )}
            </div>
          </Row>
          <Row label="Stacking" stack>
            <div className="ed-icons">
              <button type="button" className="ed-icon" aria-label="Bring to front" onClick={() => editor.order('front')}><BringToFront size={18} /></button>
              <button type="button" className="ed-icon" aria-label="Bring forward" onClick={() => editor.order('up')}><ChevronUp size={18} /></button>
              <button type="button" className="ed-icon" aria-label="Send backward" onClick={() => editor.order('down')}><ChevronDown size={18} /></button>
              <button type="button" className="ed-icon" aria-label="Send to back" onClick={() => editor.order('back')}><SendToBack size={18} /></button>
            </div>
          </Row>
          {alone && !el.lock && (
            <div className="ed-numbers">
              {([['x', 'X'], ['y', 'Y'], ['w', 'Width'], ['h', 'Height'], ['r', 'Tilt']] as const).map(([key, label]) => (
                <label key={key}>{label}
                  <input
                    type="number" className="ed-input" value={Math.round(num(el[device][key], 0))} disabled={key === 'h' && el.type === 'text'}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value) && (value >= 4 || !['w', 'h'].includes(key))) editor.frames(new Map([[el.id, { ...el[device], [key]: value }]]), 'number' + key);
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          {device === 'm' && <button type="button" className="ed-btn ed-wide" onClick={() => editor.tidyUp()}><WandSparkles size={16} aria-hidden="true" />Tidy up the phone layout</button>}
          <Toggle label="Lock in place" on={locked} set={(lock) => editor.patch(ids, { lock: lock || undefined })} />
          <button type="button" className="ed-btn ed-wide" onClick={() => editor.hide(ids, true)}><EyeOff size={16} aria-hidden="true" />Hide on {device === 'm' ? 'phones' : 'computers'}</button>
          <div className="ed-two">
            <button type="button" className="ed-btn" onClick={editor.duplicate}><Copy size={16} aria-hidden="true" />Duplicate</button>
            <button type="button" className="ed-btn ed-danger" onClick={() => editor.remove()}><Trash2 size={16} aria-hidden="true" />Delete</button>
          </div>
        </>
      )}
    </>
  );
}
