import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNostr } from '@nostrify/react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Check, ImagePlus, Music, Plus, Scissors, Search, Trash2, X } from 'lucide-react';
import { nip19 } from 'nostr-tools';

import { isNip05Like, resolveNip05 } from '@/lib/nip05';

import { ask } from '../ask';
import { addAsset, type AddedAsset } from '../assets';
import { useSpace } from '../context';
import { DEMO_OWNER, type Person } from '../demo';
import { color, isHex, num, str, type PropValue, type Props, type Theme, type ThemeColors } from '../doc';
import { loadFonts, searchFonts } from '../font-catalogue';
import { FONT_PICKS, fontStack, loadFont } from '../fonts';
import { toPerson, useMyFriends, usePeople } from '../nostr';
import { Avatar, Pic } from '../parts';
import { STICKERS } from '../stickers';
import { FILTERS } from '../effects';
import { themeVars } from '../Space';
import { artStyle } from '../textStyle';
import { wordArtStyles } from '../wordart';
import { LOOKS, type Field } from '../widgets/types';
import { Cutout } from './Cutout';

/** The controls in the settings panel, one for each kind of field a widget can have. */

export function Row({ label, children, stack, htmlFor }: { label: string; children: React.ReactNode; stack?: boolean; htmlFor?: string }) {
  return (
    <div className={stack ? 'ed-row ed-stack' : 'ed-row'}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}

export function Toggle({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="ed-toggle" onClick={() => set(!on)}>
      <span>{label}</span><i aria-hidden="true" />
    </button>
  );
}

export function Range({ label, value, min, max, step, set }: { label: string; value: number; min: number; max: number; step: number; set: (value: number) => void }) {
  const id = useId();
  const clamp = (next: number) => set(Math.min(max, Math.max(min, Math.round(next / step) * step)));
  return (
    <Row label={label} htmlFor={id}>
      <span className="ed-range">
        <input id={id} type="range" value={value} min={min} max={max} step={step} onChange={(event) => clamp(Number(event.target.value))} />
        <output>{Math.round(value * 100) / 100}</output>
      </span>
    </Row>
  );
}

/* ---- colour ---- */

const THEME_SWATCHES: [keyof ThemeColors, string][] = [
  ['text', 'Page text'], ['accent', 'Accent'], ['accent2', 'Second accent'], ['head', 'Title bars'], ['headText', 'Title bar text'],
  ['panel', 'Boxes'], ['panelText', 'Box text'], ['link', 'Links'], ['border', 'Borders'], ['bg', 'Background'],
];
const PLAIN = ['#ffffff', '#c9c9d6', '#000000', '#ff2d9e', '#e0243f', '#ff8a00', '#ffd400', '#8fe800', '#1f9d3a', '#00d9ff', '#1c5db8', '#b14dff'];

/** Theme colours come first and stay linked to the theme. `plain` leaves them out, for the theme's own colours. */
export function ColorField({ label, value, theme, set, clearable, plain }: {
  label: string; value: string; theme: Theme; set: (value: string) => void; clearable?: boolean; plain?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const shown = color(value, theme);
  return (
    <div className="ed-color">
      <button type="button" className="ed-color-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{label}</span>
        <i className={shown ? '' : 'ed-none'} style={{ background: shown || undefined }} aria-hidden="true" />
      </button>
      {open && (
        <div className="ed-color-pop">
          {!plain && (
            <div className="ed-swatches" role="group" aria-label="Theme colors">
              {THEME_SWATCHES.map(([key, name]) => (
                <button key={key} type="button" title={name} aria-label={name} aria-pressed={value === '@' + key} style={{ background: theme.c[key] }} onClick={() => set('@' + key)} />
              ))}
            </div>
          )}
          <div className="ed-swatches" role="group" aria-label="More colors">
            {PLAIN.map((hex) => <button key={hex} type="button" aria-label={hex} aria-pressed={value === hex} style={{ background: hex }} onClick={() => set(hex)} />)}
          </div>
          <div className="ed-color-row">
            <label className="ed-btn ed-any">Pick any color<input type="color" value={(shown || '#ffffff').slice(0, 7)} onChange={(event) => set(event.target.value)} /></label>
            <HexInput value={shown} set={set} />
            {clearable && <button type="button" className="ed-btn" onClick={() => { set(''); setOpen(false); }}>None</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function HexInput({ value, set }: { value: string; set: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className="ed-input ed-hex" value={draft ?? value} aria-label="Hex color" spellCheck={false} maxLength={7} placeholder="#ff2d9e"
      onChange={(event) => {
        setDraft(event.target.value);
        if (isHex(event.target.value)) set(event.target.value.toLowerCase());
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

/* ---- fonts ---- */

export function FontField({ label, value, theme, set, plain }: { label: string; value: string; theme: Theme; set: (value: string) => void; plain?: boolean }) {
  const [open, setOpen] = useState(false);
  const name = value === '@title' ? 'Title font' : value === '@body' || !value ? 'Body font' : value;
  const family = value === '@title' ? theme.title : value === '@body' || !value ? theme.body : value;
  return (
    <div className="ed-color">
      <button type="button" className="ed-color-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{label}</span><b style={{ fontFamily: fontStack(family) }}>{name}</b>
      </button>
      {open && <FontList value={value} theme={theme} plain={plain} set={(next) => { set(next); }} />}
    </div>
  );
}

function FontList({ value, theme, set, plain }: { value: string; theme: Theme; set: (value: string) => void; plain?: boolean }) {
  const [query, setQuery] = useState('');
  const { data: all } = useQuery({ queryKey: ['font-catalogue'], queryFn: loadFonts, enabled: query.length > 1, staleTime: Infinity });
  const found = query.length > 1 && all ? searchFonts(all, query).filter((font) => font.subset === 'latin').slice(0, 24).map((font) => font.family) : null;
  const groups = found ? [['Every Google font', found] as const] : [...Map.groupBy(FONT_PICKS, (pick) => pick.group)].map(([group, picks]) => [group, picks.map((pick) => pick.name)] as const);
  return (
    <div className="ed-color-pop">
      <label className="ed-search"><Search size={16} aria-hidden="true" /><input value={query} placeholder="Search 1,900 fonts" aria-label="Search fonts" onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="ed-fonts">
        {!plain && !query && (
          <>
            <FontButton label="Title font" name={theme.title} on={value === '@title'} pick={() => set('@title')} />
            <FontButton label="Body font" name={theme.body} on={value === '@body'} pick={() => set('@body')} />
          </>
        )}
        {groups.map(([group, names]) => (
          <div key={group}>
            <h4>{group}</h4>
            {names.map((name) => <FontButton key={name} label={name} name={name} on={value === name} pick={() => set(name)} />)}
          </div>
        ))}
        {found?.length === 0 && <p className="ed-hint">No font called that.</p>}
      </div>
    </div>
  );
}

function FontButton({ label, name, on, pick }: { label: string; name: string; on: boolean; pick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  // Each font is fetched when its row scrolls into sight.
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        void loadFont(name);
        watch.disconnect();
      }
    });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [name]);
  return <button ref={ref} type="button" aria-pressed={on} style={{ fontFamily: fontStack(name) }} onClick={pick}>{label}{on && <Check size={15} aria-hidden="true" />}</button>;
}

/* ---- files ---- */

export function FileButton({ accept, label, onAdd, kind = 'image' }: { accept: string; label: string; onAdd: (asset: AddedAsset, name: string) => void; kind?: 'image' | 'audio' }) {
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <>
      <label className="ed-btn ed-file">
        {kind === 'audio' ? <Music size={17} aria-hidden="true" /> : <ImagePlus size={17} aria-hidden="true" />}
        {state.busy ? 'Adding…' : label}
        <input
          type="file" accept={accept} disabled={state.busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            setState({ busy: true });
            try {
              onAdd(await addAsset(file), file.name.replace(/\.[^.]+$/, ''));
              setState({});
            } catch (error) {
              setState({ error: error instanceof Error ? error.message : 'That file didn’t work.' });
            }
          }}
        />
      </label>
      {state.error && <p className="ed-error" role="alert">{state.error}</p>}
    </>
  );
}

function MediaField({ field, value, set }: { field: Field; value: string; set: (patch: Props) => void }) {
  const audio = field.kind === 'audio';
  const own = value.startsWith('asset:');
  const [cutting, setCutting] = useState(false);
  return (
    <Row label={field.label} stack>
      {!audio && value && <Pic src={value} className="ed-pic" />}
      <FileButton
        kind={audio ? 'audio' : 'image'} accept={audio ? 'audio/*' : 'image/*'} label={value ? 'Swap the file' : audio ? 'Add an MP3' : 'Add a picture'}
        onAdd={(asset, name) => set(audio ? { [field.k]: asset.ref, title: name } : { [field.k]: asset.ref })}
      />
      {!audio && value && <button type="button" className="ed-btn" onClick={() => setCutting(true)}><Scissors size={16} aria-hidden="true" />Cut out the background</button>}
      {cutting && <Cutout src={value} onClose={() => setCutting(false)} onSave={(ref) => { set({ [field.k]: ref, fit: 'contain', cut: 'none' }); setCutting(false); }} />}
      <input
        className="ed-input" value={own ? '' : value} placeholder={own ? 'Using a file you added' : 'or paste an https:// address'} aria-label={field.label + ' address'}
        onChange={(event) => set({ [field.k]: event.target.value })}
      />
    </Row>
  );
}

/* ---- links, tables, people ---- */

function LinkField({ label, value, set }: { label: string; value: string; set: (value: string) => void }) {
  const { doc } = useSpace();
  const isPage = /^(page|popup):/.test(value);
  return (
    <Row label={label} stack>
      <select className="ed-input" value={isPage ? value : 'url'} aria-label={label + ' goes to'} onChange={(event) => set(event.target.value === 'url' ? '' : event.target.value)}>
        <option value="url">A web address or npub</option>
        <optgroup label="Go to a page">{doc.pages.map((page) => <option key={page.id} value={'page:' + page.slug}>{page.title}</option>)}</optgroup>
        {doc.pages.length > 1 && <optgroup label="Open a page as a pop-up">{doc.pages.slice(1).map((page) => <option key={page.id} value={'popup:' + page.slug}>{page.title}</option>)}</optgroup>}
      </select>
      {!isPage && <input className="ed-input" value={value} placeholder="example.com" inputMode="url" autoCapitalize="none" spellCheck={false} aria-label={label} onChange={(event) => set(event.target.value)} />}
    </Row>
  );
}

function PairsField({ field, value, set }: { field: Field; value: PropValue; set: (value: PropValue) => void }) {
  const rows = Array.isArray(value) ? value.map((row) => (Array.isArray(row) ? [str(row[0]), str(row[1])] : ['', ''])) : [];
  const [first, second] = field.columns ?? ['Label', 'Text'];
  const change = (i: number, at: number, text: string) => set(rows.map((row, k) => (k === i ? row.map((cell, c) => (c === at ? text : cell)) : row)));
  return (
    <Row label={field.label} stack>
      {rows.map((row, i) => (
        <div key={i} className="ed-pair">
          <input className="ed-input" value={row[0]} placeholder={first} aria-label={first + ' ' + (i + 1)} onChange={(event) => change(i, 0, event.target.value)} />
          <input className="ed-input" value={row[1]} placeholder={second} aria-label={second + ' ' + (i + 1)} onChange={(event) => change(i, 1, event.target.value)} />
          <button type="button" className="ed-icon" aria-label={'Remove row ' + (i + 1)} onClick={() => set(rows.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
        </div>
      ))}
      <button type="button" className="ed-btn" onClick={() => set([...rows, ['', '']])}><Plus size={16} aria-hidden="true" />Add a row</button>
    </Row>
  );
}

const HEX64 = /^[0-9a-f]{64}$/;

/** Finds people by name among the visitor's friends, then everywhere, or by npub or NIP-05. */
function usePeopleSearch(query: string) {
  const { nostr } = useNostr();
  const mine = useMyFriends();
  const known = usePeople((mine.data ?? []).slice(0, 500));
  const text = query.trim();
  const near = useMemo(() => {
    const needle = text.toLowerCase();
    return (mine.data ?? []).map((key) => known.get(key)).filter((person): person is Person => !!person && person.name.toLowerCase().includes(needle)).slice(0, 24);
  }, [text, mine.data, known]);

  const far = useQuery({
    queryKey: ['space', 'search', text],
    queryFn: async ({ signal }): Promise<Person[]> => {
      const relays = ['wss://relay.ditto.pub/', 'wss://relay.dreamith.to/'];
      const patience = { signal, limit: 5000, after: 800 };
      let key: string | null = HEX64.test(text) ? text : null;
      if (/^(nostr:)?n(pub|profile)1/.test(text)) {
        const decoded = nip19.decode(text.replace(/^nostr:/, ''));
        key = decoded.type === 'npub' ? decoded.data : decoded.type === 'nprofile' ? decoded.data.pubkey : null;
      } else if (!key && isNip05Like(text)) key = await resolveNip05(text, AbortSignal.any([signal, AbortSignal.timeout(5000)])).catch(() => null);
      if (key) {
        const events = await ask(nostr, relays, [{ kinds: [0], authors: [key], limit: 1 }], patience);
        return events.length ? events.map(toPerson) : [{ pubkey: key, name: nip19.npubEncode(key).slice(0, 12) + '…' }];
      }
      return (await ask(nostr, relays, [{ kinds: [0], search: text, limit: 16 }], patience)).map(toPerson);
    },
    enabled: text.length > 2,
    retry: false,
    staleTime: 60_000,
  });
  const seen = new Set(near.map((person) => person.pubkey));
  return { people: [...near, ...(far.data ?? []).filter((person) => !seen.has(person.pubkey))], busy: far.isFetching, signedIn: !mine.isPending || !!mine.data };
}

function PeopleField({ field, value, set, count }: { field: Field; value: PropValue; set: (value: PropValue) => void; count: number }) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const keys = Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : [];
  const people = usePeople(keys);
  const search = usePeopleSearch(query);
  const swap = (i: number, to: number) => {
    const next = [...keys];
    [next[i], next[to]] = [next[to], next[i]];
    set(next);
  };
  return (
    <Row label={field.label + ' (' + keys.length + ' of ' + count + ')'} stack>
      {!keys.length && <p className="ed-hint">Showing the first people you followed. Pick somebody to take over.</p>}
      <ol className="ed-people">
        {keys.map((key, i) => {
          const person = people.get(key) ?? DEMO_OWNER;
          return (
            <li key={key} className={i >= count ? 'ed-over' : undefined}>
              <b>{i + 1}</b><Avatar person={person} /><span>{person.name}</span>
              <button type="button" className="ed-icon" disabled={!i} aria-label={'Move ' + person.name + ' up'} onClick={() => swap(i, i - 1)}><ArrowUp size={16} /></button>
              <button type="button" className="ed-icon" disabled={i === keys.length - 1} aria-label={'Move ' + person.name + ' down'} onClick={() => swap(i, i + 1)}><ArrowDown size={16} /></button>
              <button type="button" className="ed-icon" aria-label={'Remove ' + person.name} onClick={() => set(keys.filter((item) => item !== key))}><X size={16} /></button>
            </li>
          );
        })}
      </ol>
      <label className="ed-search"><Search size={16} aria-hidden="true" /><input value={text} placeholder="Name, npub, or name@site.com" aria-label="Find people" onChange={(event) => setText(event.target.value)} /></label>
      <div className="ed-found">
        {search.people.filter((person) => !keys.includes(person.pubkey)).slice(0, 24).map((person) => (
          <button key={person.pubkey} type="button" onClick={() => set([...keys, person.pubkey])}><Avatar person={person} /><span>{person.name}</span></button>
        ))}
      </div>
      {search.busy && <p className="ed-hint">Searching…</p>}
    </Row>
  );
}

/* ---- galleries ---- */

function ArtField({ value, set }: { value: string; set: (value: string) => void }) {
  return (
    <Row label="Word art" stack>
      <div className="ed-arts">
        <button type="button" aria-pressed={!value} onClick={() => set('')}>None</button>
        <button type="button" aria-pressed={value === 'glitter'} onClick={() => set('glitter')}><span className="y-glitter" style={{ ['--ink' as string]: '#ff2d9e' }}>Glitter</span></button>
        {wordArtStyles.map((style) => (
          <button key={style.id} type="button" aria-pressed={value === style.id} onClick={() => set(style.id)}><span style={artStyle(style.id)}>{style.label}</span></button>
        ))}
      </div>
    </Row>
  );
}

function StickerField({ value, set }: { value: string; set: (value: string) => void }) {
  return (
    <Row label="Sticker" stack>
      <div className="ed-stickers">
        {STICKERS.map(({ id, label, Art, color: own }) => (
          <button key={id} type="button" aria-label={label} title={label} aria-pressed={value === id} onClick={() => set(id)}><Art color={own} /></button>
        ))}
      </div>
    </Row>
  );
}

function LinesField({ field, value, set }: { field: Field; value: PropValue; set: (value: PropValue) => void }) {
  const rows = Array.isArray(value) ? value.map((row) => (Array.isArray(row) ? str(row[0]) : '')) : [];
  const put = (next: string[]) => set(next.map((text) => [text, '']));
  return (
    <Row label={field.label} stack>
      {rows.map((text, i) => (
        <div key={i} className="ed-line">
          <input className="ed-input" value={text} aria-label={field.label + ' ' + (i + 1)} onChange={(event) => put(rows.map((row, k) => (k === i ? event.target.value : row)))} />
          <button type="button" className="ed-icon" aria-label={'Remove ' + (i + 1)} onClick={() => put(rows.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
        </div>
      ))}
      {rows.length < 12 && <button type="button" className="ed-btn" onClick={() => put([...rows, ''])}><Plus size={16} aria-hidden="true" />Add one</button>}
    </Row>
  );
}

function ImagesField({ field, value, set }: { field: Field; value: PropValue; set: (value: PropValue) => void }) {
  const pics = Array.isArray(value) ? value.filter((pic): pic is string => typeof pic === 'string') : [];
  const swap = (i: number, to: number) => {
    const next = [...pics];
    [next[i], next[to]] = [next[to], next[i]];
    set(next);
  };
  return (
    <Row label={field.label} stack>
      <div className="ed-pics">
        {pics.map((pic, i) => (
          <span key={pic + i}>
            <Pic src={pic} />
            <button type="button" className="ed-icon" disabled={!i} aria-label={'Move picture ' + (i + 1) + ' earlier'} onClick={() => swap(i, i - 1)}><ArrowUp size={15} /></button>
            <button type="button" className="ed-icon" aria-label={'Remove picture ' + (i + 1)} onClick={() => set(pics.filter((_, k) => k !== i))}><X size={15} /></button>
          </span>
        ))}
      </div>
      {pics.length < 40 && <FileButton accept="image/*" label="Add a picture" onAdd={(asset) => set([...pics, asset.ref])} />}
    </Row>
  );
}

function PagesField({ field, value, set }: { field: Field; value: PropValue; set: (value: PropValue) => void }) {
  const { doc, page: here } = useSpace();
  const slugs = Array.isArray(value) ? value.filter((slug): slug is string => typeof slug === 'string') : [];
  const others = doc.pages.filter((page) => page.id !== here.id);
  return (
    <Row label={field.label} stack>
      {others.map((page) => <Toggle key={page.id} label={page.title} on={slugs.includes(page.slug)} set={(on) => set(on ? [...slugs, page.slug] : slugs.filter((slug) => slug !== page.slug))} />)}
      <p className="ed-hint">{others.length ? 'Hide these pages from the menu under Pages if visitors should only find them here.' : 'Make another page first, under Pages. Each one can be a tab.'}</p>
    </Row>
  );
}

/** Every style of box, drawn in the page's own theme. */
export function LookPicker({ value, theme, set, plain }: { value: string; theme: Theme; set: (value: string) => void; plain?: boolean }) {
  return (
    <div className="ed-looks">
      {LOOKS.filter(([id]) => !plain || id !== 'theme').map(([id, name]) => (
        <button key={id} type="button" aria-pressed={(value || 'theme') === id} onClick={() => set(id)}>
          <span className="y-vars" style={themeVars(theme)}><span className={'y-panel y-look-' + (id === 'theme' ? theme.panel : id)}><span className="y-head"><span className="y-head-text">Aa</span></span><span className="y-body" /></span></span>
          {name}
        </button>
      ))}
    </div>
  );
}

function FilterPicker({ p, set }: { p: Props; set: (value: string) => void }) {
  const src = p.src || (Array.isArray(p.pics) && p.pics[0]) || '/crew/cat.svg';
  return (
    <div className="ed-filters">
      {FILTERS.map(([id, name, css]) => <button key={id} type="button" aria-pressed={str(p.xf) === id} onClick={() => set(id)}><Pic src={src} style={{ filter: css || undefined }} />{name}</button>)}
    </div>
  );
}

const DEFAULTS: Record<string, number> = { fs: 13, lh: 1.4, xb: 100, xc: 100, xs: 100, zoom: 100, px: 50, py: 50, ga: 180, xh: 0, xu: 0 };

/** One field, whatever its kind, with its help text. */
export function FieldControl(props: { field: Field; p: Props; theme: Theme; set: (patch: Props, key?: string) => void }) {
  return <>{Control(props)}{props.field.note && <p className="ed-hint">{props.field.note}</p>}</>;
}

function Control({ field, p, theme, set }: { field: Field; p: Props; theme: Theme; set: (patch: Props, key?: string) => void }) {
  const id = 'ed-field-' + field.k;
  const value = p[field.k];
  const put = (next: PropValue) => set({ [field.k]: next }, field.k);
  switch (field.kind) {
    case 'text':
      return <Row label={field.label} stack htmlFor={id}><input id={id} className="ed-input" value={str(value)} placeholder={field.placeholder} onChange={(event) => put(event.target.value)} /></Row>;
    case 'area':
      return <Row label={field.label} stack htmlFor={id}><textarea id={id} className="ed-input" rows={4} value={str(value)} placeholder={field.placeholder} onChange={(event) => put(event.target.value)} /></Row>;
    case 'code':
      return <Row label={field.label} stack htmlFor={id}><textarea id={id} className="ed-input ed-code" rows={field.k === 'html' ? 8 : 5} value={str(value)} spellCheck={false} autoCapitalize="none" autoCorrect="off" onChange={(event) => put(event.target.value)} /></Row>;
    case 'date':
      return <Row label={field.label} stack htmlFor={id}><input id={id} type="datetime-local" className="ed-input" value={str(value)} onChange={(event) => put(event.target.value)} /></Row>;
    case 'look':
      return <Row label={field.label} stack><LookPicker value={str(value)} theme={theme} set={put} /></Row>;
    case 'filter':
      return <Row label={field.label} stack><FilterPicker p={p} set={put} /></Row>;
    case 'lines':
      return <LinesField field={field} value={value ?? []} set={put} />;
    case 'images':
      return <ImagesField field={field} value={value ?? []} set={put} />;
    case 'pages':
      return <PagesField field={field} value={value ?? []} set={put} />;
    case 'select':
      return (
        <Row label={field.label} htmlFor={id}>
          <select id={id} className="ed-input" value={str(value) || field.options?.[0][0]} onChange={(event) => put(event.target.value)}>
            {field.options?.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        </Row>
      );
    case 'toggle':
      return <Toggle label={field.label} on={value === true} set={put} />;
    case 'range': {
      const fallback = DEFAULTS[field.k] ?? field.min ?? 0;
      return <Range label={field.label} value={num(value, fallback)} min={field.min ?? 0} max={field.max ?? 100} step={field.step ?? 1} set={put} />;
    }
    case 'color':
      return <ColorField label={field.label} value={str(value)} theme={theme} set={put} clearable />;
    case 'font':
      return <FontField label={field.label} value={str(value)} theme={theme} set={put} />;
    case 'image':
    case 'audio':
      return <MediaField field={field} value={str(value)} set={(patch) => set(patch, field.k)} />;
    case 'link':
      return <LinkField label={field.label} value={str(value)} set={put} />;
    case 'pairs':
      return <PairsField field={field} value={value ?? []} set={put} />;
    case 'people':
      return <PeopleField field={field} value={value ?? []} set={put} count={num(p.count, 8)} />;
    case 'art':
      return <ArtField value={str(value)} set={put} />;
    case 'sticker':
      return <StickerField value={str(value)} set={put} />;
  }
}
