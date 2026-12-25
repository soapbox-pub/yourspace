import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Check, ChevronLeft, CircleHelp, Copy, Eye, ImageIcon, Layers, LayoutTemplate, Monitor, Palette, PenLine, Plus, Redo2, Rows3, SlidersHorizontal, Smartphone, SquareStack, Trash2, Type, Undo2, X,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { LoginArea } from '@/components/auth/LoginArea';
import { useAppContext } from '@/hooks/useAppContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { getEffectiveBlossomServers } from '@/lib/appBlossom';

import { SpaceContext, type SpaceContextValue } from '../context';
import { WIDTH, type SpaceDoc } from '../doc';
import { blossomUrls, usePublishedSpace } from '../site';
import { SpaceView, useFonts } from '../Space';
import { widget } from '../widgets';
import { AddPanel, type Grab, type NewThing } from './add';
import { LayoutPanel } from './layouts';
import { BackgroundPanel, Inspector, LayersPanel, nameOf, PagesPanel, ThemePanel } from './panels';
import { PublishDialog } from './PublishDialog';
import { Stage } from './Stage';
import { useEditor, usePage, type Editor } from './store';


const PANELS = [
  { id: 'add', label: 'Add', Icon: Plus }, { id: 'layouts', label: 'Layouts', Icon: LayoutTemplate }, { id: 'theme', label: 'Themes', Icon: Palette }, { id: 'back', label: 'Background', Icon: ImageIcon },
  { id: 'pages', label: 'Pages', Icon: Rows3 }, { id: 'layers', label: 'Layers', Icon: Layers },
] as const;
type PanelId = (typeof PANELS)[number]['id'];
type Part = 'content' | 'style' | 'arrange';

const TIPS_SEEN = 'yourspace:tips-seen';

interface Carried extends NewThing {
  x: number;
  y: number;
}

export function EditorShell({ editor, compact }: { editor: Editor; compact: boolean }) {
  const { user } = useCurrentUser();
  const { config } = useAppContext();
  const { doc, device, sel, typing, canUndo, canRedo, dirty, multi, drawing } = useEditor(editor, (state) => state);
  const page = usePage(editor);
  // Room for the settings column to stay put. On anything narrower it floats over
  // the canvas; either way selecting something never resizes the page under the pointer.
  const wide = useMediaQuery('(min-width: 1180px)');
  const [panel, setPanel] = useState<PanelId | null>(compact ? null : 'add');
  const [part, setPart] = useState<Part | null>(null);
  const [carried, setCarried] = useState<Carried | null>(null);
  const [preview, setPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [tips, setTips] = useState(() => !localStorage.getItem(TIPS_SEEN));
  const [note, setNote] = useState<{ text: string; doc: SpaceDoc } | null>(null);
  const published = usePublishedSpace(user?.pubkey);
  useFonts(doc);

  const assetUrls = useMemo(() => {
    const own = getEffectiveBlossomServers(config.blossomServerMetadata, config.useAppBlossomServers);
    return blossomUrls([...new Set([...(published.data?.servers ?? []), ...own])]);
  }, [published.data?.servers, config.blossomServerMetadata, config.useAppBlossomServers]);
  const context = useMemo<SpaceContextValue>(
    () => ({ owner: user?.pubkey, mode: 'edit', device, doc, theme: doc.theme, page, standalone: false, assetUrls, go: () => {} }),
    [user?.pubkey, device, doc, page, assetUrls],
  );

  const say = useCallback((text: string) => setNote({ text, doc: editor.state.doc }), [editor]);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 7000);
    return () => clearTimeout(timer);
  }, [note]);

  // On a phone, the settings sheet belongs to the selection.
  const [lastSel, setLastSel] = useState(sel);
  if (lastSel !== sel) {
    setLastSel(sel);
    if (compact && !sel.length) setPart(null);
    if (compact && sel.length) setPanel(null);
  }

  useEffect(() => {
    if (part && editor.state.sel[0]) editor.reveal(editor.state.sel[0]);
  }, [part, editor]);

  useEffect(() => {
    window.addEventListener('beforeunload', editor.flush);
    document.addEventListener('visibilitychange', editor.flush);
    return () => {
      window.removeEventListener('beforeunload', editor.flush);
      document.removeEventListener('visibilitychange', editor.flush);
    };
  }, [editor]);

  useEffect(() => {
    if (preview || publishing || drawing) return;
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const command = event.ctrlKey || event.metaKey;
      const name = event.key.toLowerCase();
      const run = (work: () => void) => { event.preventDefault(); work(); };
      if (command && name === 'z') run(event.shiftKey ? editor.redo : editor.undo);
      else if (command && name === 'y') run(editor.redo);
      else if (command && name === 'c') editor.copy();
      else if (command && name === 'x') { editor.copy(); editor.remove(); }
      else if (command && name === 'v') run(editor.paste);
      else if (command && name === 'd') run(editor.duplicate);
      else if (command && name === 'g') run(event.shiftKey ? editor.ungroup : editor.group);
      else if (command && name === 'a') run(() => editor.select(editor.page.els.filter((el) => !el[editor.state.device].hide && !el.lock).map((el) => el.id)));
      else if (command) return;
      else if (name === 'delete' || name === 'backspace') run(() => editor.remove());
      else if (name === 'escape') editor.select([]);
      else if (name === ']') editor.order('up');
      else if (name === '[') editor.order('down');
      else if (name === 'enter' && editor.selected()[0]?.type === 'text') run(() => editor.select([editor.state.sel[0]], editor.state.sel[0]));
      else if (name.startsWith('arrow') && !target.closest('button')) {
        const step = event.shiftKey ? 10 : 1;
        run(() => editor.nudge(name === 'arrowleft' ? -step : name === 'arrowright' ? step : 0, name === 'arrowup' ? -step : name === 'arrowdown' ? step : 0));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [editor, preview, publishing, drawing]);

  /* ---- dragging something new onto the page ---- */

  const add = useCallback((thing: NewThing, at?: { x: number; y: number }) => {
    editor.add(thing.type, thing.p, { size: thing.size, at });
    if (compact) setPanel(null);
  }, [editor, compact]);

  const carry = useRef<{ thing: NewThing; from: { x: number; y: number }; on: boolean; touch: boolean; hold: number } | null>(null);
  const grab: Grab = (thing, event: ReactPointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const touch = event.pointerType === 'touch';
    const from = { x: event.clientX, y: event.clientY };
    const lift = () => {
      if (!carry.current) return;
      carry.current.on = true;
      if (touch) navigator.vibrate?.(12);
      setCarried({ ...thing, ...from });
    };
    // A finger has to rest first, so that swiping still scrolls the shelf.
    carry.current = { thing, from, on: false, touch, hold: touch ? window.setTimeout(lift, 260) : 0 };
  };

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const c = carry.current;
      if (!c || !event.isPrimary) return;
      const far = Math.hypot(event.clientX - c.from.x, event.clientY - c.from.y);
      if (!c.on) {
        if (c.touch) {
          if (far > 10) { clearTimeout(c.hold); carry.current = null; }
          return;
        }
        if (far < 5) return;
        c.on = true;
      }
      setCarried({ ...c.thing, x: event.clientX, y: event.clientY });
    };
    const up = (event: PointerEvent) => {
      const c = carry.current;
      if (!c || !event.isPrimary) return;
      clearTimeout(c.hold);
      carry.current = null;
      setCarried(null);
      if (!c.on) { add(c.thing); return; }
      const stage = document.querySelector('.ed-stage')?.getBoundingClientRect();
      const canvas = document.querySelector<HTMLElement>('.ed-stage .y-canvas');
      if (!stage || !canvas || event.clientX < stage.left || event.clientX > stage.right || event.clientY < stage.top || event.clientY > stage.bottom) return;
      const box = canvas.getBoundingClientRect();
      const k = box.width / WIDTH[editor.state.device];
      add(c.thing, { x: (event.clientX - box.left) / k, y: (event.clientY - box.top) / k });
    };
    const cancel = () => {
      clearTimeout(carry.current?.hold);
      carry.current = null;
      setCarried(null);
    };
    const still = (event: TouchEvent) => carry.current?.on && event.cancelable && event.preventDefault();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', still, { passive: false });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('touchmove', still);
    };
  }, [add, editor]);

  const closeTips = () => {
    localStorage.setItem(TIPS_SEEN, '1');
    setTips(false);
  };

  /* ---- drawing ---- */

  if (preview) return <Preview editor={editor} owner={user?.pubkey} assetUrls={assetUrls} compact={compact} onClose={() => setPreview(false)} />;

  const [first] = page.els.filter((el) => sel.includes(el.id));
  const body = panel && (
    <>
      {panel === 'add' && <AddPanel grab={grab} editor={editor} onAdd={(thing) => add(thing)} />}
      {panel === 'layouts' && <LayoutPanel editor={editor} published={published.data?.doc} say={say} />}
      {panel === 'theme' && <ThemePanel editor={editor} owner={user?.pubkey} />}
      {panel === 'back' && <BackgroundPanel editor={editor} />}
      {panel === 'pages' && <PagesPanel editor={editor} />}
      {panel === 'layers' && <LayersPanel editor={editor} />}
    </>
  );
  const auto = page.auto === device;
  const devices = (
    <div className="ed-devices" role="group" aria-label="Layout being edited">
      <button type="button" aria-pressed={device === 'd'} aria-label="Computer layout" title="Computer layout" onClick={() => editor.setDevice('d')}><Monitor size={18} /></button>
      <button type="button" aria-pressed={device === 'm'} aria-label="Phone layout" title="Phone layout" onClick={() => editor.setDevice('m')}><Smartphone size={18} /></button>
    </div>
  );

  return (
    <SpaceContext value={context}>
      <div className={'ed ' + (compact ? 'ed-compact' : 'ed-roomy') + (carried ? ' ed-carrying' : '')}>
        <header className="ed-top">
          <Link to="/" className="ed-home" aria-label="YourSpace home">
            {compact ? <ChevronLeft size={22} aria-hidden="true" /> : <><img src="/icon.svg" alt="" /><b>yourspace</b></>}
          </Link>
          <button type="button" className="ed-icon" aria-label="Undo" disabled={!canUndo} onClick={editor.undo}><Undo2 size={19} /></button>
          <button type="button" className="ed-icon" aria-label="Redo" disabled={!canRedo} onClick={editor.redo}><Redo2 size={19} /></button>
          {!compact && doc.pages.length > 1 && (
            <select className="ed-input ed-pagepick" value={page.id} aria-label="Page" onChange={(event) => editor.openPage(event.target.value)}>
              {doc.pages.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          )}
          <span className="ed-gap" />
          {devices}
          <span className="ed-gap" />
          {!compact && <button type="button" className="ed-icon" aria-label="How to use the editor" title="Help" onClick={() => setTips(true)}><CircleHelp size={19} /></button>}
          {!compact && <span className="ed-saved" role="status">{dirty ? 'Draft saved here' : 'Published'}</span>}
          <button type="button" className="ed-btn" onClick={() => { editor.select([]); setPreview(true); }}><Eye size={17} aria-hidden="true" />{!compact && 'Preview'}</button>
          <button type="button" className="ed-btn ed-go" onClick={() => setPublishing(true)}>Publish</button>
          {!compact && <LoginArea compact className="ed-login" />}
        </header>

        <div className="ed-main">
          {!compact && (
            <>
              <nav className="ed-rail" aria-label="Editor panels">
                {PANELS.filter(({ id }) => !wide || id !== 'layers').map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(panel === id ? null : id)}><Icon size={21} aria-hidden="true" />{label}</button>)}
              </nav>
              {body && (wide || !sel.length) && <aside className={wide ? 'ed-side' : 'ed-side ed-floating ed-from-left'} aria-label="Editor panel">{body}</aside>}
            </>
          )}

          <Stage key={compact ? 'c' : 'r'} editor={editor} owner={user?.pubkey} assetUrls={assetUrls} compact={compact} onOpen={() => compact && setPart('content')} onLayouts={() => setPanel('layouts')} />
          {!compact && <DeviceNote auto={auto} device={device} editor={editor} />}

          {!compact && (wide || sel.length > 0) && (
            <aside className={'ed-side ed-right' + (wide ? '' : ' ed-floating')} aria-label={sel.length ? 'Settings for what’s selected' : 'Layers'}>
              {sel.length ? <Inspector key={first?.id} editor={editor} /> : <><h2>Layers</h2><LayersPanel editor={editor} /></>}
            </aside>
          )}
        </div>

        {compact && !drawing && (sel.length > 0 && first ? (
          <>
            {part && !typing && (
              <Sheet title={sel.length > 1 ? sel.length + ' things' : widget(first.type)?.label ?? ''} onClose={() => setPart(null)}
                tabs={<div className="ed-chips" role="tablist">{(['content', 'style', 'arrange'] as const).map((id) => <button key={id} type="button" role="tab" aria-selected={part === id} onClick={() => setPart(id)}>{id === 'content' ? 'Content' : id === 'style' ? 'Style' : 'Arrange'}</button>)}</div>}
              >
                <Inspector key={first.id} editor={editor} part={part} />
              </Sheet>
            )}
            <nav className="ed-bar" aria-label={'Actions for ' + nameOf(first)}>
              <button type="button" onClick={() => editor.select([])}><Check size={21} aria-hidden="true" />Done</button>
              {sel.length === 1 && first.type === 'text' && <button type="button" aria-pressed={typing === first.id} onClick={() => { setPart(null); editor.select([first.id], first.id); }}><Type size={21} aria-hidden="true" />Type</button>}
              {sel.length === 1 && <button type="button" aria-pressed={part === 'content'} onClick={() => setPart(part === 'content' ? null : 'content')}><PenLine size={21} aria-hidden="true" />Edit</button>}
              <button type="button" aria-pressed={part === 'style' || part === 'arrange'} onClick={() => setPart(part === 'style' || part === 'arrange' ? null : sel.length === 1 ? 'style' : 'arrange')}><SlidersHorizontal size={21} aria-hidden="true" />Style</button>
              <button type="button" onClick={editor.duplicate}><Copy size={21} aria-hidden="true" />Copy</button>
              <button type="button" aria-pressed={multi} onClick={() => editor.set({ multi: !multi })}><SquareStack size={21} aria-hidden="true" />{multi ? 'Tap more' : 'Select'}</button>
              <button type="button" onClick={() => editor.remove()}><Trash2 size={21} aria-hidden="true" />Delete</button>
            </nav>
          </>
        ) : (
          <>
            {body && (
              <Sheet title={PANELS.find(({ id }) => id === panel)?.label ?? ''} onClose={() => setPanel(null)} hidden={!!carried}>
                {panel === 'layers' && <DeviceNote auto={auto} device={device} editor={editor} />}
                {body}
                {panel === 'pages' && <div className="ed-account"><LoginArea /></div>}
              </Sheet>
            )}
            <nav className="ed-bar" aria-label="Editor panels">
              {PANELS.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(panel === id ? null : id)}><Icon size={21} aria-hidden="true" />{label}</button>)}
            </nav>
          </>
        ))}

        {carried && <Ghosted thing={carried} />}
        {/* Gone once anything else changes, when Undo would no longer mean this. */}
        {note?.doc === doc && <p className="ed-toast" role="status">{note.text}{canUndo && <button type="button" className="ed-undo" onClick={() => { editor.undo(); setNote(null); }}>Undo</button>}<button type="button" aria-label="Close" onClick={() => setNote(null)}><X size={16} /></button></p>}
        {publishing && <PublishDialog editor={editor} onClose={() => setPublishing(false)} />}
        {tips && !drawing && <Tips compact={compact} onClose={closeTips} />}
      </div>
    </SpaceContext>
  );
}

function Tips({ compact, onClose }: { compact: boolean; onClose: () => void }) {
  const lines = compact
    ? [['Add', 'puts something new on the page.'], ['Tap', 'to select. Then drag to move, or pinch to resize.'], ['Hold', 'to pick something up right away.'], ['Layouts', 'is where you start over.'], ['The phone and computer buttons', 'up top switch between your two layouts.']]
    : [['Drag', 'things in from the left, or click to drop them in the middle.'], ['Click', 'anything to change it. Settings open on the right.'], ['Double-click', 'text to type.'], ['Layouts', 'is where you start over.'], ['The phone button', 'up top shows how your page looks on a phone, and you can rearrange that, too.']];
  return (
    <div className="ed-tips" role="dialog" aria-label="How to use the editor">
      <img src="/icon.svg" alt="" />
      <div>
        <h2>How to build your page</h2>
        <ul>{lines.map(([what, does]) => <li key={what}><b>{what}</b> {does}</li>)}</ul>
        <button type="button" className="ed-btn ed-lime" onClick={onClose}>Start building</button>
      </div>
    </div>
  );
}

function DeviceNote({ auto, device, editor }: { auto: boolean; device: 'd' | 'm'; editor: Editor }) {
  const [here, there] = device === 'm' ? ['phone', 'computer'] : ['computer', 'phone'];
  if (auto) return <p className="ed-device-note">This {here} layout follows your {there} layout until you move something here.</p>;
  if (device === 'd') return null;
  return (
    <p className="ed-device-note">
      <button type="button" onClick={() => editor.tidyUp()}>Tidy up</button> closes gaps and overlaps here.{' '}
      <button type="button" onClick={() => editor.relayout()}>Start over from the {there} layout</button>
    </p>
  );
}

function Sheet({ title, tabs, onClose, hidden, children }: { title: string; tabs?: React.ReactNode; onClose: () => void; hidden?: boolean; children: React.ReactNode }) {
  const [tall, setTall] = useState(false);
  const from = useRef<number | null>(null);
  return (
    <section className={'ed-sheet' + (tall ? ' ed-tall' : '') + (hidden ? ' ed-away' : '')} aria-label={title}>
      <header
        onPointerDown={(event) => { from.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerUp={(event) => {
          const dy = from.current === null ? 0 : event.clientY - from.current;
          from.current = null;
          if (dy < -30) setTall(true);
          else if (dy > 30) { if (tall) setTall(false); else onClose(); }
        }}
      >
        <i aria-hidden="true" />
        <h2>{title}</h2>
        <button type="button" className="ed-icon" aria-label="Close" onPointerDown={(event) => event.stopPropagation()} onClick={onClose}><X size={20} /></button>
      </header>
      {tabs}
      <div className="ed-sheet-body">{children}</div>
    </section>
  );
}

/** What's under the pointer while something new is dragged in. */
function Ghosted({ thing }: { thing: Carried }) {
  const def = widget(thing.type);
  const [w, h] = thing.size ?? def?.size ?? [120, 60];
  const k = Math.min(1, 220 / w, 160 / h);
  return <div className="ed-ghost" style={{ left: thing.x, top: thing.y, width: w * k, height: h * k }}>{def?.type === 'gif' ? <img src={String(thing.p?.src)} alt="" /> : def?.label}</div>;
}

function Preview({ editor, owner, assetUrls, compact, onClose }: { editor: Editor; owner?: string; assetUrls: SpaceContextValue['assetUrls']; compact: boolean; onClose: () => void }) {
  const { doc, device } = useEditor(editor, (state) => state);
  const [slug, setSlug] = useState(() => editor.page.slug);
  const phone = device === 'm' && !compact;
  return (
    <div className="ed-preview">
      <header className="ed-top">
        <button type="button" className="ed-btn ed-go" onClick={onClose}><PenLine size={17} aria-hidden="true" />Back to editing</button>
        <span className="ed-gap" />
        {!compact && (
          <div className="ed-devices">
            <button type="button" aria-pressed={device === 'd'} aria-label="Computer" onClick={() => editor.setDevice('d')}><Monitor size={18} /></button>
            <button type="button" aria-pressed={device === 'm'} aria-label="Phone" onClick={() => editor.setDevice('m')}><Smartphone size={18} /></button>
          </div>
        )}
      </header>
      <div className={phone ? 'ed-preview-page ed-phone' : 'ed-preview-page'}>
        <div><SpaceView doc={doc} owner={owner} slug={slug} go={setSlug} assetUrls={assetUrls} minHeight="100%" /></div>
      </div>
    </div>
  );
}
