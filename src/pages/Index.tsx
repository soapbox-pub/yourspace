import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useSeoMeta } from '@unhead/react';
import { nip19 } from 'nostr-tools';
import { Link, useNavigate } from 'react-router-dom';

import { Logo } from '@/components/Logo';
import { TopBar } from '@/components/TopBar';
import { SlimeDrip, ZebraStrip } from '@/space/art';
import '@/space/editor/editor.css';
import { Bat, Bunny, DevilHeart, Ghost } from '@/space/characters';
import { SpaceContext, type SpaceContextValue } from '@/space/context';
import type { El, Props } from '@/space/doc';
import { LayoutCard } from '@/space/editor/layouts';
import { useNeighbors, usePeople } from '@/space/nostr';
import { Avatar } from '@/space/parts';
import { Inside } from '@/space/Canvas';
import { Thumb, themeVars, useFonts } from '@/space/Space';
import { settle, templateDoc, TEMPLATES, themePreset } from '@/space/templates';
import { measureText } from '@/space/textStyle';
import { widget } from '@/space/widgets';

const WORDMARK = [
  ['Y', 'text-ys-pink', 0], ['O', 'text-ys-orange', -7], ['U', 'text-ys-yellow', 3], ['R', 'text-ys-lime', -3], ['S', 'text-ys-cyan', 5],
  ['P', 'text-ys-violet', -9], ['A', 'text-ys-pink', 7], ['C', 'text-ys-orange', 0], ['E', 'text-ys-yellow', -5],
] as const;

export default function Index() {
  useSeoMeta({
    title: 'YourSpace: build your own homepage',
    description: 'Drag a Top 8, a wall, and as many stickers as you like onto a page that belongs to you. Built on Nostr.',
  });
  const navigate = useNavigate();

  return (
    <div className="overflow-x-clip bg-ys-grape text-white">
      <TopBar />

      <section className="ys-sky relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-safe-or-5 pb-14 pt-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pb-20 lg:pt-14">
          <div className="relative z-10">
            <h1 aria-label="YourSpace" className="-rotate-2 select-none">
              <span aria-hidden="true" className="inline-block whitespace-nowrap">
                {WORDMARK.map(([letter, tone, dy], i) => (
                  <span key={i} className={'ys-outline inline-block font-display text-[min(17vw,5.6rem)] font-black italic leading-none ' + tone} style={{ transform: 'translateY(' + dy + 'px)' }}>{letter}</span>
                ))}
              </span>
            </h1>
            <p className="ys-outline-sm mt-6 font-display text-3xl font-extrabold italic sm:text-4xl">a home page that’s actually <span className="whitespace-nowrap text-ys-pink">yours !!</span></p>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-ys-lavender">
              Drag on a Top 8, a wall, your profile song, and far too many stickers. Your friends and posts come from Nostr, and the page is signed with your key, so no company can delete it.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Link to="/edit" className="ys-gel">build your page</Link>
              <a href="#layouts" className="font-semibold text-ys-lavender underline underline-offset-4 hover:text-white">See the layouts</a>
            </div>
          </div>
          <Toy />
        </div>
        <ZebraStrip className="-mb-1 block h-10 w-full scale-x-105" />
      </section>

      <section id="layouts" className="scroll-mt-14 bg-ys-pastel text-ys-navy">
        <div className="mx-auto max-w-7xl px-safe-or-5 pt-14">
          <h2 className="font-display text-4xl font-black italic sm:text-5xl">Twelve layouts to start from</h2>
          <p className="mt-2 max-w-xl text-lg text-ys-dusk">Swap in your own words and pictures, or take the whole thing apart.</p>
        </div>
        <div className="ed-layouts !max-w-7xl !px-5 !pb-16 !pt-8">
          {TEMPLATES.map((template) => <LayoutCard key={template.id} template={template} height={270} pick={() => navigate('/edit?layout=' + template.id)} />)}
        </div>
      </section>

      <Phones />
      <Neighbors />

      <section className="relative overflow-hidden bg-[#8fe800] px-5 py-20 text-center text-ys-navy">
        <Bunny className="absolute bottom-6 left-[8%] hidden w-32 -rotate-6 sm:block" />
        <DevilHeart className="absolute right-[8%] top-10 hidden w-28 rotate-12 sm:block" />
        <h2 className="font-display text-4xl font-black italic sm:text-6xl">Your space is waiting</h2>
        <p className="mx-auto mt-3 max-w-md text-lg font-medium">Start without an account. You only need a Nostr key when you publish.</p>
        <Link to="/edit" className="ys-gel mt-8" style={{ background: 'linear-gradient(180deg, #dcb0ff 0%, #9a35e8 55%, #7a1fc2 100%)', color: '#ffffff' }}>build your page</Link>
      </section>

      <footer className="bg-ys-edge px-safe-or-6 pb-safe-offset-10 pt-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 text-ys-lavender sm:flex-row sm:justify-between">
          <Logo className="text-white" />
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2" aria-label="About YourSpace">
            <a className="underline underline-offset-4 hover:text-white" href="https://gitworkshop.dev/npub10qdp2fc9ta6vraczxrcs8prqnv69fru2k6s2dj48gqjcylulmtjsg9arpj/yourspace" target="_blank" rel="noreferrer noopener">Source code</a>
            <a className="underline underline-offset-4 hover:text-white" href="https://soapbox.pub" target="_blank" rel="noreferrer noopener">Team Soapbox</a>
            <a className="underline underline-offset-4 hover:text-white" href="https://ditto.pub/npub1mjh8kk24x8lqufaeag7f83xsu0ykn2r7fk7z60t4x45g35nyer0qkw6jxt" target="_blank" rel="noreferrer noopener">YourSpace on Nostr</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/* ---- a little page to push around ---- */

interface Piece {
  id: string;
  type: string;
  p?: Props;
  /** Position and size, in percent of the box across and pixels down. */
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  fx?: string;
}

const PIECES: Piece[] = [
  { id: 'title', type: 'text', p: { t: 'boo’s space', z: 44, f: '@title', art: 'bubble', b: true, i: true }, x: 5, y: 18, w: 270, h: 56, r: -3 },
  { id: 'top8', type: 'top8', p: { title: 'boo’s Top 8', count: 8, cols: 4, tally: false }, x: 34, y: 92, w: 300, h: 262 },
  { id: 'wall', type: 'wall', p: { title: 'boo’s wall', count: 3 }, x: 3, y: 292, w: 296, h: 210, r: -1 },
  { id: 'music', type: 'music', p: { title: 'something emo', src: '' }, x: 44, y: 380, w: 262, h: 74, r: 2 },
  { id: 'ghost', type: 'sticker', p: { id: 'ghost' }, x: 5, y: 108, w: 150, h: 150, fx: 'float' },
  { id: 'heart', type: 'sticker', p: { id: 'heart' }, x: 80, y: 52, w: 72, h: 72, r: 14 },
  { id: 'star', type: 'sticker', p: { id: 'star' }, x: 60, y: 14, w: 58, h: 58, r: -12, fx: 'pulse' },
  { id: 'badge', type: 'badge88', x: 58, y: 474, w: 150, h: 52, r: -4 },
];

function Toy() {
  const doc = useMemo(() => ({ ...templateDoc(TEMPLATES[2]), theme: themePreset('boo').theme }), []);
  useFonts(doc);
  const [order, setOrder] = useState(PIECES.map((piece) => piece.id));
  const [shift, setShift] = useState<Record<string, [number, number]>>({});
  const drag = useRef<{ id: string; x: number; y: number; from: [number, number] } | null>(null);
  const context = useMemo<SpaceContextValue>(
    () => ({ mode: 'thumb', device: 'd', doc, theme: doc.theme, page: doc.pages[0], standalone: false, assetUrls: () => [], go: () => {} }),
    [doc],
  );

  const down = (event: ReactPointerEvent<HTMLDivElement>, id: string) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id, x: event.clientX, y: event.clientY, from: shift[id] ?? [0, 0] };
    setOrder((now) => [...now.filter((item) => item !== id), id]);
  };
  const move = (event: ReactPointerEvent) => {
    const d = drag.current;
    if (d) setShift((now) => ({ ...now, [d.id]: [d.from[0] + event.clientX - d.x, d.from[1] + event.clientY - d.y] }));
  };

  return (
    <SpaceContext value={context}>
      <div className="relative">
        <div className="y-vars relative h-[548px] rounded-2xl border-[3px] border-ys-edge bg-[#6b34a8] shadow-[0_8px_0_rgb(12_17_48/0.5)]" style={{ ...themeVars(doc.theme), backgroundImage: 'repeating-conic-gradient(#7a3fbb 0% 25%, #6b34a8 0% 50%)', backgroundSize: '44px 44px' }}>
          {PIECES.map((piece) => {
            const [dx, dy] = shift[piece.id] ?? [0, 0];
            const frame = { x: 0, y: 0, w: piece.w, h: piece.h };
            const el: El = { id: piece.id, type: piece.type, p: { ...widget(piece.type)?.p, ...piece.p }, d: frame, m: frame, fx: piece.fx };
            return (
              <div
                key={piece.id} className="y-el cursor-grab touch-none select-none active:cursor-grabbing [&_*]:pointer-events-none"
                style={{ left: 'min(' + piece.x + '%, calc(100% - ' + piece.w + 'px))', top: piece.y, width: piece.w, height: piece.h, zIndex: order.indexOf(piece.id) + 1, transform: 'translate(' + dx + 'px, ' + dy + 'px) rotate(' + (piece.r ?? 0) + 'deg)' }}
                onPointerDown={(event) => down(event, piece.id)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
              >
                <Inside el={el} />
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-center font-display text-lg font-bold italic text-ys-lavender">Go on, drag stuff around.</p>
      </div>
    </SpaceContext>
  );
}

/* ---- one page, two layouts ---- */

function Phones() {
  const doc = useMemo(() => {
    const raw = templateDoc(TEMPLATES[1]);
    return settle(raw, (el, width, scale) => measureText(el, raw.theme, width, scale));
  }, []);
  return (
    <section className="ys-section-img relative overflow-hidden px-safe-or-5 pb-20 pt-32">
      <SlimeDrip className="absolute inset-x-0 top-0 h-24 w-full" />
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <h2 className="ys-outline font-display text-4xl font-black italic sm:text-5xl">Build from your phone</h2>
          <p className="mt-5 max-w-md rounded-xl bg-ys-navy/85 p-4 text-lg leading-relaxed">
            Tap to select, drag to move, and pinch to resize. Design your page on a phone or a computer, and YourSpace arranges the other version for you. You can rearrange that version, too.
          </p>
        </div>
        <div className="relative pb-6 pr-[22%]">
          <Thumb doc={doc} height={430} className="rounded-xl border-[3px] border-ys-edge shadow-2xl max-sm:!h-72" />
          <div className="absolute bottom-0 right-0 w-[34%] max-w-52 rotate-3 overflow-hidden rounded-[1.6rem] border-[6px] border-ys-edge bg-ys-edge shadow-2xl">
            <Thumb doc={doc} device="m" height={400} className="max-sm:!h-60" />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---- published pages ---- */

function Neighbors() {
  const sites = useNeighbors(60);
  const events = [...new Map((sites.data ?? []).map((event) => [event.pubkey, event])).values()].slice(0, 24);
  const people = usePeople(events.map((event) => event.pubkey));
  return (
    <section className="relative bg-white px-safe-or-5 py-16 text-ys-navy" style={{ backgroundImage: 'repeating-linear-gradient(transparent 0 31px, rgb(77 124 255 / 0.14) 31px 32px)' }}>
      <div className="mx-auto max-w-6xl">
        <h2 className="flex items-center gap-3 font-display text-4xl font-black italic sm:text-5xl">New pages on YourSpace<Bat className="w-14 shrink-0" /></h2>
        {sites.isPending && <p className="mt-6 text-lg">Loading pages…</p>}
        {!sites.isPending && !events.length && (
          <div className="mt-6 flex flex-wrap items-center gap-6">
            <Ghost className="w-24" />
            <p className="max-w-md text-lg">Nobody has moved in yet, so the first page here could be yours. <Link to="/edit" className="font-bold text-[#7a1fc2] underline underline-offset-4">Build your page</Link></p>
          </div>
        )}
        <ul className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-4 lg:grid-cols-6">
          {events.map((event) => {
            const person = people.get(event.pubkey)!;
            const title = event.tags.find(([name]) => name === 'title')?.[1];
            return (
              <li key={event.id}>
                <Link to={'/' + nip19.npubEncode(event.pubkey)} className="block font-semibold hover:underline">
                  <span className="block truncate">{person.name}</span>
                  <Avatar person={person} className="my-1.5 w-full !rounded-lg !border-[3px] !border-ys-edge text-4xl" />
                  <span className="line-clamp-2 text-sm font-normal text-ys-dusk">{title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
