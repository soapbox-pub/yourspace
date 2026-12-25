import { useRef, useState } from 'react';
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, AppWindow, ArrowDown, ArrowUp,
  BringToFront, ChevronDown, ChevronUp, Copy, Eye, EyeOff, Group, Lock, LockOpen, PenLine, Plus, SendToBack, Trash2, Ungroup, WandSparkles,
} from 'lucide-react';
import { useNostr } from '@nostrify/react';
import { useQuery } from '@tanstack/react-query';

import { ProfileDialog } from '@/components/ProfileDialog';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { gifUrl } from '@/lib/gifcities';

import { contrast, inkOn, shade } from '../color';
import { useSharedThemes, useShareTheme } from '../community';
import { cursorPresets } from '../cursors';
import { MOTIONS, num, str, WEATHERS, type El, type SpaceDoc, type Theme } from '../doc';
import { useSignIn } from '../parts';
import { TILES, backgroundStyle } from '../patterns';
import { STICKERS } from '../stickers';
import { themeFromDitto, THEMES, type ThemePreset } from '../themes';
import { backgroundPresets } from '../wallpapers';
import { fieldsOf, widget } from '../widgets';
import { ColorField, FieldControl, FileButton, FontField, LookPicker, Range, Row, Toggle } from './fields';
import { useEditor, usePage, type Editor } from './store';
import './editor.css';

/* ---- themes ---- */

function swatchDoc(preset: ThemePreset): React.CSSProperties {
  return { ...backgroundStyle(preset.bg, preset.bg.image || undefined, 0.5), borderRadius: 8 };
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

function SharedThemes({ editor }: { editor: Editor }) {
  const doc = useEditor(editor, (state) => state.doc);
  const { user } = useCurrentUser();
  const signIn = useSignIn();
  const themes = useSharedThemes();
  const share = useShareTheme();
  const [name, setName] = useState('');
  const [shown, setShown] = useState(12);
  const current: ThemePreset = { theme: doc.theme, bg: doc.bg, weather: doc.weather, cursor: doc.cursor, trail: doc.trail };
  return (
    <>
      <h3>Share this theme</h3>
      <form className="ed-newpage" onSubmit={(event) => { event.preventDefault(); if (!user) signIn(); else if (name.trim()) share.mutate({ name: name.trim(), preset: current }, { onSuccess: () => setName('') }); }}>
        <input className="ed-input" value={name} maxLength={60} placeholder="Name your theme" aria-label="Theme name" onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="ed-btn" disabled={share.isPending}>{share.isPending ? 'Sharing…' : 'Share'}</button>
      </form>
      {share.isSuccess && <p className="ed-hint" role="status">Shared. People can use this theme here and on Ditto.</p>}
      {share.error && <p className="ed-error" role="alert">{share.error.message}</p>}
      <h3>Themes from people</h3>
      {themes.isPending && <p className="ed-hint">Loading themes…</p>}
      <div className="ed-themes">{themes.data?.slice(0, shown).map(({ id, preset }) => <ThemeCard key={id} preset={preset} on={doc.theme.id === preset.theme.id} pick={() => editor.theme(preset)} />)}</div>
      {(themes.data?.length ?? 0) > shown && <button type="button" className="ed-btn" onClick={() => setShown(shown + 24)}>Show more themes</button>}
    </>
  );
}

export function ThemePanel({ editor, owner }: { editor: Editor; owner?: string }) {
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
      <p className="ed-hint">Themes change colors, fonts, and the background. Everything on the page stays where you put it.</p>
      <div className="ed-themes">
        {ditto.data && <ThemeCard preset={ditto.data} on={theme.id === 'ditto'} pick={() => editor.theme(ditto.data!)} />}
        {THEMES.map((preset) => <ThemeCard key={preset.theme.id} preset={preset} on={theme.id === preset.theme.id} pick={() => editor.theme(preset)} />)}
      </div>
      <h3>Make your own theme</h3>
      <FontField label="Title font" value={theme.title} theme={theme} plain set={(title) => edit({ title }, 'title')} />
      <FontField label="Body font" value={theme.body} theme={theme} plain set={(body) => edit({ body }, 'body')} />
      <Row label="Box style" stack><LookPicker value={theme.panel} theme={theme} plain set={(panel) => edit({ panel }, 'panel')} /></Row>
      <Range label="Corner rounding" value={theme.radius} min={0} max={32} step={1} set={(radius) => edit({ radius }, 'radius')} />
      {colors.map(([key, label]) => <ColorField key={key} label={label} value={theme.c[key]} theme={theme} plain set={paint(key)} />)}
      <SharedThemes editor={editor} />
    </>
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
      <ColorField label="Fade to" value={bg.fade ?? ''} theme={theme} plain clearable set={(fade) => edit({ fade: fade || undefined }, 'fade')} />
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
                <button type="button" className="ed-icon" aria-pressed={!!page.hidden} title={page.hidden ? 'Hidden from the page menu' : 'In the page menu'} aria-label={(page.hidden ? 'Show ' : 'Hide ') + page.title + ' in the page menu'} onClick={() => editor.hidePage(page.id, !page.hidden)}>{page.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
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
      <button type="button" className="ed-btn ed-wide" onClick={() => editor.addPage(title || 'Copy of ' + (doc.pages.find((page) => page.id === pageId)?.title ?? 'page'), { copy: true })}><Copy size={16} aria-hidden="true" />Copy the page you’re on</button>
      <button type="button" className="ed-btn ed-wide" onClick={() => editor.addPage(title || 'Pop-up', { hidden: true })}><AppWindow size={16} aria-hidden="true" />Make a pop-up</button>
      <p className="ed-hint">The Page menu widget lists these for visitors, except ones with the eye crossed out. To use a pop-up, give a button or picture a link to one.</p>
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
  const [profile, setProfile] = useState(false);
  const { user } = useCurrentUser();
  const signIn = useSignIn();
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
      {tab === 'content' && alone && ['profile', 'about'].includes(el.type) && <button type="button" className="ed-btn ed-wide" onClick={() => (user ? setProfile(true) : signIn())}><PenLine size={16} aria-hidden="true" />Edit your name, picture, and bio</button>}
      {profile && <ProfileDialog onClose={() => setProfile(false)} />}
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
          {!alone && !els.every((item) => item.g && item.g === el.g) && <button type="button" className="ed-btn ed-wide" onClick={editor.group}><Group size={16} aria-hidden="true" />Group these</button>}
          {els.some((item) => item.g) && <button type="button" className="ed-btn ed-wide" onClick={editor.ungroup}><Ungroup size={16} aria-hidden="true" />Ungroup</button>}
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
