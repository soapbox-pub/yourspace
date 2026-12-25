import { useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, Clapperboard, Gamepad2, Heart, MousePointerClick, PenLine, Search, Smile, Sparkles, Sticker, Type, type LucideIcon } from 'lucide-react';

import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useGifSearch } from '@/hooks/useGifSearch';
import { gifUrl } from '@/lib/gifcities';

import { useSharePack, useStickerPacks, type StickerPack } from '../community';
import type { Background, Props, SpaceDoc, Theme } from '../doc';
import { useNapplets } from '../napplets';
import { usePeople } from '../nostr';
import { Pic, useSignIn } from '../parts';
import { STICKERS } from '../stickers';
import { Thumb } from '../Space';
import { WIDGETS } from '../widgets';
import type { WidgetDef } from '../widgets/types';
import { FileButton } from './fields';
import { useEditor, type Editor } from './store';

/** The Add panel: everything that can go on a page, shown the way it will look there. */

export interface NewThing {
  type: string;
  p?: Props;
  size?: [number, number];
}

/** Starts dragging something new out of a panel. A plain click or tap adds it instead. */
export type Grab = (thing: NewThing, event: ReactPointerEvent) => void;

interface ShelfProps {
  editor: Editor;
  grab: Grab;
  onAdd: (thing: NewThing) => void;
}

type ShelfId = 'social' | 'basics' | 'media' | 'interact' | 'decor' | 'apps' | 'stickers' | 'gifs';
const SHELVES: { id: ShelfId; label: string; line: string; Icon: LucideIcon }[] = [
  { id: 'social', label: 'Friends and posts', line: 'Top 8, wall, photos', Icon: Heart },
  { id: 'basics', label: 'Text and basics', line: 'Titles, buttons, boxes', Icon: Type },
  { id: 'media', label: 'Pictures and media', line: 'Photos, music, embeds', Icon: Clapperboard },
  { id: 'interact', label: 'For visitors to do', line: 'Polls, quizzes, tip jar', Icon: MousePointerClick },
  { id: 'stickers', label: 'Stickers', line: 'The crew and packs', Icon: Sticker },
  { id: 'gifs', label: 'GIFs', line: 'Straight from GeoCities', Icon: Smile },
  { id: 'apps', label: 'Mini apps', line: 'Games and tools', Icon: Gamepad2 },
  { id: 'decor', label: 'Decorations', line: 'Marquees, dividers, badges', Icon: Sparkles },
];
const FAVORITES = ['top8', 'wall', 'image', 'music', 'embed', 'reactions'];

/** Props for something that can be dragged out, clicked, or picked with the keyboard. */
const grabbable = (thing: NewThing, { grab, onAdd }: Pick<ShelfProps, 'grab' | 'onAdd'>) => ({
  type: 'button' as const,
  onPointerDown: (event: ReactPointerEvent) => grab(thing, event),
  onClick: (event: React.MouseEvent) => { if (event.detail === 0) onAdd(thing); },
});

export function AddPanel(props: ShelfProps) {
  const { editor } = props;
  const [shelf, setShelf] = useState<ShelfId | null>(null);
  const [query, setQuery] = useState('');
  const theme = useEditor(editor, (state) => state.doc.theme);
  const bg = useEditor(editor, (state) => state.doc.bg);
  const needle = query.trim().toLowerCase();
  const found = needle ? WIDGETS.filter((def) => def.shelf !== 'hidden' && (def.label + ' ' + def.hint + ' ' + def.type).toLowerCase().includes(needle)) : null;
  const here = SHELVES.find(({ id }) => id === shelf);
  const cards = (defs: WidgetDef[]) => <div className="ed-cards">{defs.map((def) => <WidgetCard key={def.type} def={def} theme={theme} bg={bg} {...props} />)}</div>;

  if (here && !found) {
    return (
      <>
        <button type="button" className="ed-back" onClick={() => setShelf(null)}><ChevronLeft size={19} aria-hidden="true" />{here.label}</button>
        {shelf === 'basics' && <TextStarters {...props} />}
        {shelf === 'decor' && <DrawButton editor={editor} />}
        {shelf === 'stickers' ? <StickerShelf {...props} /> : shelf === 'gifs' ? <GifShelf {...props} /> : shelf === 'apps' ? <AppShelf {...props} />
          : cards(WIDGETS.filter((def) => def.shelf === shelf && def.type !== 'text'))}
      </>
    );
  }
  return (
    <>
      <label className="ed-search"><Search size={16} aria-hidden="true" /><input value={query} placeholder="Search widgets" aria-label="Search widgets" onChange={(event) => setQuery(event.target.value)} /></label>
      {found ? (
        <>{found.length ? cards(found) : <p className="ed-hint">No widget called “{query}.” Try Mini apps, or build one with Your own code.</p>}</>
      ) : (
        <>
          <div className="ed-shelves">
            {SHELVES.map(({ id, label, line, Icon }) => (
              <button key={id} type="button" onClick={() => setShelf(id)}><Icon size={21} aria-hidden="true" /><b>{label}</b><small>{line}</small></button>
            ))}
          </div>
          <DrawButton editor={editor} />
          <h3>Popular</h3>
          {cards(FAVORITES.flatMap((type) => WIDGETS.find((def) => def.type === type) ?? []))}
        </>
      )}
    </>
  );
}

function DrawButton({ editor }: { editor: Editor }) {
  return <button type="button" className="ed-btn ed-wide" onClick={() => editor.set({ drawing: true, sel: [], typing: null })}><PenLine size={17} aria-hidden="true" />Draw on the page</button>;
}

const STARTERS: { label: string; style: React.CSSProperties; thing: NewThing }[] = [
  { label: 'Big title', style: { fontSize: 24, fontWeight: 800 }, thing: { type: 'text', p: { t: 'BIG TITLE', z: 64, f: '@title', a: 'center' }, size: [520, 74] } },
  { label: 'Heading', style: { fontSize: 18, fontWeight: 700 }, thing: { type: 'text', p: { t: 'a heading', z: 32, f: '@title' }, size: [360, 40] } },
  { label: 'Paragraph', style: { fontSize: 14 }, thing: { type: 'text', p: { t: 'Type a paragraph here. Say something about your day.', z: 16 }, size: [320, 50] } },
  { label: 'Word art', style: { fontSize: 20, fontWeight: 800, color: '#b14dff', transform: 'skewY(-4deg)' }, thing: { type: 'text', p: { t: 'Word Art', z: 72, f: 'Anton', art: 'rainbow', a: 'center' }, size: [420, 84] } },
];

function TextStarters(props: ShelfProps) {
  return <div className="ed-starters">{STARTERS.map(({ label, style, thing }) => <button key={label} style={style} {...grabbable(thing, props)}>{label}</button>)}</div>;
}

const page = (id: string, title: string): SpaceDoc['pages'][number] => ({ id, slug: id === 'one' ? '' : id, title, auto: null, els: [] });

function WidgetCard({ def, theme, bg, ...props }: ShelfProps & { def: WidgetDef; theme: Theme; bg: Background }) {
  const doc = useMemo<SpaceDoc>(() => {
    const [w, h] = def.size;
    const f = { x: (960 - w) / 2, y: 0, w, h };
    const el = { id: def.type, type: def.type, p: def.type === 'image' ? { ...def.p, src: '/crew/cat.svg' } : def.p, d: f, m: f };
    const others = def.type === 'nav' || def.type === 'tabs' ? [page('pics', 'Pics'), page('blog', 'Blog')] : [];
    return {
      v: 1, title: '', description: '', updated: 0, theme, bg, weather: 'none', cursor: '', trail: false,
      pages: [{ ...page('one', 'Home'), els: [el] }, ...others],
    };
  }, [def, theme, bg]);
  const [w, h] = def.size;
  const k = Math.min(128 / w, 82 / h, 0.62);
  return (
    // The preview has buttons of its own in it, so the card's button lies over the top.
    <div className="ed-card">
      <span className="ed-card-pic" style={{ background: bg.color }}>
        <span style={{ position: 'absolute', left: '50%', top: '50%', width: 960 * k, height: h * k, transform: 'translate(-50%, -50%)' }}><Thumb doc={doc} height={h * k} /></span>
      </span>
      <b>{def.label}</b>
      <small>{def.hint}</small>
      <button className="ed-cover" aria-label={'Add ' + def.label} {...grabbable({ type: def.type }, props)} />
    </div>
  );
}

/* ---- stickers ---- */

function StickerShelf(props: ShelfProps) {
  const packs = useStickerPacks();
  const [open, setOpen] = useState<StickerPack | null>(null);
  const [making, setMaking] = useState(false);
  const people = usePeople((packs.data ?? []).slice(0, 60).map((pack) => pack.pubkey));
  if (making) return <PackMaker onDone={() => setMaking(false)} />;
  if (open) {
    return (
      <>
        <button type="button" className="ed-back" onClick={() => setOpen(null)}><ChevronLeft size={19} aria-hidden="true" />{open.title}</button>
        <p className="ed-hint">By {people.get(open.pubkey)?.name}</p>
        <div className="ed-stickers">
          {open.stickers.map(({ name, url }) => <button key={url} title={name} aria-label={name} {...grabbable({ type: 'gif', p: { src: url, alt: name }, size: [110, 110] }, props)}><img src={url} alt="" loading="lazy" draggable={false} /></button>)}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="ed-stickers">
        {STICKERS.map(({ id, label, Art, color, tall }) => <button key={id} title={label} aria-label={label} {...grabbable({ type: 'sticker', p: { id }, size: [110, 110 * (tall ?? 1)] }, props)}><Art color={color} /></button>)}
      </div>
      <h3>Sticker packs from people</h3>
      <button type="button" className="ed-btn ed-wide" onClick={() => setMaking(true)}>Make your own pack</button>
      {packs.isPending && <p className="ed-hint">Loading packs…</p>}
      <div className="ed-packs">
        {packs.data?.slice(0, 60).map((pack) => (
          <button key={pack.id} type="button" onClick={() => setOpen(pack)}>
            <span>{pack.stickers.slice(0, 4).map(({ url }) => <img key={url} src={url} alt="" loading="lazy" />)}</span>
            <b>{pack.title}</b><small>{pack.stickers.length} stickers</small>
          </button>
        ))}
      </div>
    </>
  );
}

function PackMaker({ onDone }: { onDone: () => void }) {
  const { user } = useCurrentUser();
  const signIn = useSignIn();
  const share = useSharePack();
  const [name, setName] = useState('');
  const [pics, setPics] = useState<{ ref: string; name: string }[]>([]);
  return (
    <form className="ed-maker" onSubmit={(event) => { event.preventDefault(); if (!user) signIn(); else share.mutate({ name: name.trim(), pics }, { onSuccess: onDone }); }}>
      <button type="button" className="ed-back" onClick={onDone}><ChevronLeft size={19} aria-hidden="true" />New sticker pack</button>
      <input className="ed-input" required maxLength={60} value={name} placeholder="Name the pack" aria-label="Pack name" onChange={(event) => setName(event.target.value)} />
      <FileButton accept="image/*" label="Add a picture" onAdd={(asset, file) => setPics([...pics, { ref: asset.ref, name: file }])} />
      <div className="ed-stickers">{pics.map((pic) => <button key={pic.ref} type="button" aria-label={'Remove ' + pic.name} title="Remove" onClick={() => setPics(pics.filter((item) => item !== pic))}><Pic src={pic.ref} /></button>)}</div>
      <p className="ed-hint">Anyone can use a pack once it’s shared. Pictures with see-through backgrounds work best.</p>
      {share.error && <p className="ed-error" role="alert">{share.error.message}</p>}
      <button type="submit" className="ed-btn ed-lime" disabled={share.isPending || pics.length < 3 || !name.trim()}>{share.isPending ? 'Sharing…' : user ? 'Share the pack' : 'Sign in to share'}</button>
    </form>
  );
}

/* ---- mini apps ---- */

function AppShelf(props: ShelfProps) {
  const apps = useNapplets();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(24);
  const needle = query.trim().toLowerCase();
  const pasted = /^(nostr:)?(naddr|nevent)1[a-z0-9]+$/.test(needle) ? query.trim().replace(/^nostr:/, '') : null;
  const found = (apps.data ?? []).filter((app) => (app.title + ' ' + app.about).toLowerCase().includes(needle));
  const people = usePeople(found.slice(0, shown).map((app) => app.pubkey));
  const thing = (ref: string, title: string): NewThing => ({ type: 'napplet', p: { ref, title }, size: [380, 400] });
  return (
    <>
      <p className="ed-hint">Small apps other people made and published on Nostr. Each runs sealed off from your page.</p>
      <label className="ed-search"><Search size={16} aria-hidden="true" /><input value={query} placeholder="Search, or paste an naddr" aria-label="Search mini apps" onChange={(event) => setQuery(event.target.value)} /></label>
      {pasted && <button type="button" className="ed-btn ed-wide" onClick={() => props.onAdd(thing(pasted, 'Mini app'))}>Add this app</button>}
      {apps.isPending && <p className="ed-hint">Finding apps…</p>}
      {apps.data && !found.length && !pasted && <p className="ed-hint">No apps match that.</p>}
      <div className="ed-apps">
        {found.slice(0, shown).map((app) => (
          <button key={app.ref} {...grabbable(thing(app.ref, app.title), props)}>
            {app.icon ? <img src={app.icon} alt="" loading="lazy" draggable={false} /> : <i aria-hidden="true">{app.title.charAt(0)}</i>}
            <span><b>{app.title}</b><small>{app.about}</small><small>by {people.get(app.pubkey)?.name}</small></span>
          </button>
        ))}
      </div>
      {found.length > shown && <button type="button" className="ed-btn" onClick={() => setShown(shown + 24)}>Show more apps</button>}
    </>
  );
}

/* ---- GIFs ---- */

const GIF_IDEAS = ['under construction', 'email', 'welcome', 'fire', 'dancing', 'cat', 'star', 'heart', 'skull', 'new', 'alien', 'rainbow'];

function GifShelf(props: ShelfProps) {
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
      <div className="ed-chips">{GIF_IDEAS.map((idea) => <button key={idea} type="button" aria-pressed={query === idea} onClick={() => { setText(''); setQuery(idea); setShown(24); }}>{idea}</button>)}</div>
      {gifs.isPending && <p className="ed-hint">Digging through the archive. The first search takes a few seconds.</p>}
      {gifs.error && <p className="ed-error">The GIF archive isn’t answering. Try again in a minute.</p>}
      {gifs.data?.length === 0 && <p className="ed-hint">No GIFs for “{query}.”</p>}
      <div className="ed-gifs">
        {gifs.data?.slice(0, shown).map((gif) => {
          const k = Math.min(1, 300 / Math.max(gif.width || 100, 1));
          const thing: NewThing = { type: 'gif', p: { src: gifUrl(gif.checksum), alt: gif.text.slice(0, 80) }, size: [(gif.width || 100) * k, (gif.height || 100) * k] };
          return <button key={gif.checksum} aria-label={gif.text || 'GIF'} {...grabbable(thing, props)}><img src={gif.url} alt="" loading="lazy" draggable={false} /></button>;
        })}
      </div>
      {(gifs.data?.length ?? 0) > shown && <button type="button" className="ed-btn" onClick={() => setShown(shown + 36)}>Show more GIFs</button>}
      <p className="ed-hint">From GifCities, the Internet Archive’s GeoCities collection.</p>
    </>
  );
}
