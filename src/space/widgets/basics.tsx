import { useEffect, useRef, useState } from 'react';

import { shade, inkOn } from '../color';
import { useSpace } from '../context';
import { color, num, str, type El, type Props } from '../doc';
import { fontStack } from '../fonts';
import { useFriends, useOwner, useWall } from '../nostr';
import { fill, OwnText, Panel, Pic, useLink, useMedia } from '../parts';
import { patternImage } from '../patterns';
import { sticker } from '../stickers';
import { artStyle, fontName, textStyle } from '../textStyle';
import type { Field, WidgetDef } from './types';

/** The non-social half of the shelf: text, pictures, shapes, buttons, music, and web junk. */

const FONT_FIELDS: Field[] = [
  { k: 'f', label: 'Font', kind: 'font' },
  { k: 'c', label: 'Color', kind: 'color' },
];

function Linked({ to, children, className, style }: { to: unknown; children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const link = useLink(to);
  if (!link.href) return <div className={className ?? 'y-fill'} style={style}>{children}</div>;
  return <a {...link} className={className ?? 'y-linked'} style={style}>{children}</a>;
}

/* ---- text ---- */

function Text({ el }: { el: El }) {
  const { theme, device, mode } = useSpace();
  const owner = useOwner();
  const { p } = el;
  const base = textStyle(el, theme, el[device].s ?? 1);
  const raw = str(p.t);
  // Shown exactly as typed while editing, so what's measured is what's seen.
  const words = <OwnText text={fill(raw, owner)} />;
  const art = artStyle(p.art);
  if (p.art === 'glitter') {
    return (
      <Linked to={p.link} className="y-text" style={{ ...base, ['--ink' as string]: base.color }}>
        <span className={mode === 'edit' ? 'y-glitter y-editing-art' : 'y-glitter'}>{words}</span>
      </Linked>
    );
  }
  const fade = color(p.c3, theme);
  if (fade && !Object.keys(art).length) {
    const fill = { backgroundImage: 'linear-gradient(' + num(p.ga, 180, 0, 360) + 'deg, ' + base.color + ', ' + fade + ')', backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' };
    return <Linked to={p.link} className="y-text" style={base}><span className="y-art" style={fill}>{words}</span></Linked>;
  }
  if (Object.keys(art).length) {
    return <Linked to={p.link} className="y-text" style={base}><span className="y-art" style={art}>{words}</span></Linked>;
  }
  return <Linked to={p.link} className="y-text" style={base}>{words}</Linked>;
}

/* ---- pictures and shapes ---- */

const CUTS: Record<string, React.CSSProperties> = {
  round: { borderRadius: 16 },
  circle: { borderRadius: '50%' },
  heart: { clipPath: 'polygon(50% 94%, 38% 84%, 18% 66%, 6% 48%, 3% 32%, 8% 17%, 19% 8%, 32% 7%, 43% 13%, 50% 23%, 57% 13%, 68% 7%, 81% 8%, 92% 17%, 97% 32%, 94% 48%, 82% 66%, 62% 84%)' },
  star: { clipPath: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)' },
};
const FRAMES = new Set(['polaroid', 'tape', 'stamp']);

function Image({ el }: { el: El }) {
  const { theme } = useSpace();
  const { p } = el;
  const cut = str(p.cut);
  const width = num(p.bw, 0, 0, 40);
  const border = width ? { border: width + 'px solid ' + color(p.bc, theme, theme.c.border) } : {};
  return (
    <Linked to={p.link}>
      <div className={'y-fill' + (FRAMES.has(cut) ? ' y-frame-' + cut : '')} style={{ position: 'relative', ...CUTS[cut], ...border, overflow: FRAMES.has(cut) ? undefined : 'hidden' }}>
        <Pic src={p.src} alt={str(p.alt)} style={{ display: 'block', width: '100%', height: '100%', objectFit: p.fit === 'contain' ? 'contain' : 'cover', objectPosition: num(p.px, 50, 0, 100) + '% ' + num(p.py, 50, 0, 100) + '%', transform: num(p.zoom, 100, 100, 400) > 100 ? 'scale(' + num(p.zoom, 100, 100, 400) / 100 + ')' : undefined, transformOrigin: num(p.px, 50, 0, 100) + '% ' + num(p.py, 50, 0, 100) + '%', imageRendering: p.crisp === true ? 'pixelated' : undefined }} />
      </div>
    </Linked>
  );
}

function StickerArt({ el }: { el: El }) {
  const { theme } = useSpace();
  const def = sticker(el.p.id);
  return (
    <Linked to={el.p.link}>
      <def.Art color={color(el.p.c, theme, def.color)} style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }} />
    </Linked>
  );
}

function Shape({ el }: { el: El }) {
  const { theme } = useSpace();
  const { p } = el;
  const kind = str(p.kind, 'box');
  if (kind === 'themed') return <Panel el={el} title={str(p.title)}>{null}</Panel>;
  const main = color(p.c, theme, theme.c.panel);
  const second = color(p.c2, theme, theme.c.accent);
  const pattern = patternImage(str(p.pattern), second);
  const fade = color(p.c3, theme);
  const width = num(p.bw, 0, 0, 40);
  return (
    <div
      className="y-fill"
      style={{
        backgroundColor: main,
        backgroundImage: [pattern?.image, fade && 'linear-gradient(' + num(p.ga, 180, 0, 360) + 'deg, ' + main + ', ' + fade + ')'].filter(Boolean).join(', ') || undefined,
        ...(kind === 'box' ? { borderRadius: num(p.rad, 0, 0, 200) } : CUTS[kind]),
        border: width ? width + 'px ' + (p.dash === true ? 'dashed ' : 'solid ') + color(p.bc, theme, theme.c.border) : undefined,
      }}
    />
  );
}

/* ---- buttons, badges, dividers ---- */

function Button({ el }: { el: El }) {
  const { theme } = useSpace();
  const { p } = el;
  const link = useLink(p.link);
  const face = str(p.face, 'gel');
  const main = color(p.c, theme, theme.c.accent);
  const style = {
    '--fill': main,
    color: color(p.tc, theme, face === 'outline' ? main : inkOn(main)),
    fontFamily: fontStack(fontName(p.f || '@title', theme)),
    fontSize: num(p.z, 20, 8, 80),
    fontWeight: 700,
  } as React.CSSProperties;
  const className = 'y-button y-button-' + face;
  const label = str(p.t, 'click me');
  return link.href ? <a {...link} className={className} style={style}>{label}</a> : <span className={className} style={style}>{label}</span>;
}

function Badge88({ el }: { el: El }) {
  const { theme } = useSpace();
  const { p } = el;
  const back = color(p.c, theme, '#1b1b6e');
  const pattern = patternImage(str(p.pattern), shade(back, 0.18));
  return (
    <Linked to={p.link}>
      <div className="y-88" style={{ backgroundColor: back, backgroundImage: pattern?.image, color: color(p.tc, theme, inkOn(back)) }}>
        <span>{str(p.t)}</span>
      </div>
    </Linked>
  );
}

const DIVIDERS: Record<string, (a: string, b: string) => React.CSSProperties> = {
  line: (a) => ({ background: a, height: 3 }),
  dashed: (a) => ({ borderTop: '4px dashed ' + a, height: 0 }),
  dotted: (a) => ({ borderTop: '6px dotted ' + a, height: 0 }),
  double: (a) => ({ borderTop: '6px double ' + a, height: 0 }),
  groove: () => ({ borderTop: '3px groove #ccc', height: 0 }),
  rainbow: () => ({ background: 'linear-gradient(90deg,#ff2d2d,#ff9a00,#ffe600,#2bd12b,#1fb4ff,#8a3ffc,#ff2d9e)', height: 6 }),
  zebra: (a, b) => ({ background: 'repeating-linear-gradient(115deg, ' + a + ' 0 14px, ' + b + ' 14px 26px)', height: '100%' }),
};

const GLYPHS: Record<string, string> = {
  hearts: 'M12 21C5 15 2 11 2 7a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 8-10 14Z',
  stars: 'M12 1.5 15 9l8 .4-6.2 5L19 22l-7-4.3L5 22l2.200-7.600L1 9.400 9 9Z',
  diamonds: 'M12 1 22 12 12 23 2 12Z',
  paws: 'M12 12c4 0 7 4 6 7s-4 2-6 2-5 1-6-2 2-7 6-7ZM5 7a2.300 3 0 1 0 .1 0ZM9.500 3a2.300 3 0 1 0 .1 0ZM14.500 3a2.300 3 0 1 0 .1 0ZM19 7a2.300 3 0 1 0 .1 0Z',
};

function Divider({ el }: { el: El }) {
  const { theme } = useSpace();
  const { p } = el;
  const a = color(p.c, theme, theme.c.accent);
  const b = color(p.c2, theme, theme.c.bg);
  const kind = str(p.kind, 'hearts');
  const glyph = GLYPHS[kind];
  const base: React.CSSProperties = { display: 'flex', alignItems: 'center', width: '100%', height: '100%' };
  if (glyph) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="24" viewBox="-6 0 36 24"><path fill="' + a + '" d="' + glyph + '"/></svg>';
    return <div style={{ ...base, background: 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") center / auto min(100%, 28px) repeat-x' }} />;
  }
  return <div style={base}><div style={{ width: '100%', ...(DIVIDERS[kind] ?? DIVIDERS.line)(a, b) }} /></div>;
}

function Marquee({ el }: { el: El }) {
  const { theme } = useSpace();
  const owner = useOwner();
  const { p } = el;
  const text = fill(str(p.t), owner);
  const speed = num(p.speed, 5, 1, 10);
  return (
    <div
      className="y-marquee"
      style={{
        background: color(p.bg, theme) || undefined, color: color(p.c, theme, theme.c.text),
        fontFamily: fontStack(fontName(p.f || '@title', theme)), fontSize: num(p.z, 20, 8, 120), fontWeight: 700,
        ['--speed' as string]: Math.max(6, Math.round((text.length * 0.55 + 14) * (6 / speed))) + 's',
      }}
    >
      <div><span>{text}</span><span aria-hidden="true">{text}</span></div>
    </div>
  );
}

/* ---- video and music ---- */

const YOUTUBE = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/;

function Video({ el }: { el: El }) {
  const { mode } = useSpace();
  const text = str(el.p.src);
  const id = YOUTUBE.exec(text)?.[1];
  const media = useMedia(id ? '' : text);
  const [playing, setPlaying] = useState(false);

  if (id) {
    // Nothing loads from YouTube but a still until somebody presses play.
    const still = { backgroundImage: 'url("https://i.ytimg.com/vi/' + id + '/hqdefault.jpg")' };
    if (mode !== 'view') return <div className="y-video-still" style={still}><b>▶</b></div>;
    if (!playing) return <button type="button" className="y-video-still" style={{ ...still, border: 0 }} onClick={() => setPlaying(true)} aria-label="Play video"><b>▶</b></button>;
    return (
      <iframe
        className="y-video" title={str(el.p.alt, 'Video')} src={'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1'}
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  }
  if (!media.src) return <div className="y-video-still"><span>{mode === 'view' ? 'No video yet' : 'Add a video'}</span></div>;
  return <video className="y-video" src={media.src} controls={mode === 'view'} playsInline preload="metadata" onError={media.onError} />;
}

function Music({ el }: { el: El }) {
  const { mode } = useSpace();
  const { p } = el;
  const media = useMedia(p.src);
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);
  const label = [str(p.title) || 'untitled', str(p.artist)].filter(Boolean).join(' · ');

  // The song somebody picked for their page starts with the visitor's first tap:
  // browsers block sound before that.
  useEffect(() => {
    if (mode !== 'view' || p.auto !== true || !media.src) return;
    const start = (event: Event) => {
      if ((event.target as Element | null)?.closest?.('.y-music')) return;
      void audio.current?.play().catch(() => {});
    };
    window.addEventListener('pointerup', start, { once: true });
    return () => window.removeEventListener('pointerup', start);
  }, [mode, p.auto, media.src]);

  const toggle = () => {
    const player = audio.current;
    if (!player) return;
    if (player.paused) void player.play().catch(() => setFailed(true));
    else player.pause();
  };

  return (
    <div className={on ? 'y-music y-on' : 'y-music'}>
      <button type="button" onClick={toggle} disabled={mode === 'view' && !media.src} aria-label={on ? 'Pause' : 'Play'}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d={on ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 3 21 12 7 21Z'} /></svg>
      </button>
      <div className="y-music-title">
        <span className="y-eq" aria-hidden="true"><i /><i /><i /></span>
        {failed ? 'this song won’t play' : media.src ? label : mode === 'thumb' ? 'boo · 2 spooky 4 u' : mode === 'view' ? 'no song yet' : 'add a song'}
      </div>
      <input type="range" min={0} max={1000} value={Math.round(at * 1000)} aria-label="Position in the song"
        onChange={(event) => {
          const player = audio.current;
          if (player && Number.isFinite(player.duration)) player.currentTime = (Number(event.target.value) / 1000) * player.duration;
        }}
      />
      {media.src && mode === 'view' && (
        <audio
          ref={audio} src={media.src} loop={p.loop !== false} preload="none" onError={media.onError}
          onPlay={() => { setOn(true); setFailed(false); }} onPause={() => setOn(false)}
          onTimeUpdate={(event) => setAt(event.currentTarget.currentTime / (event.currentTarget.duration || 1))}
        />
      )}
    </div>
  );
}

/* ---- navigation, tables, counters ---- */

function NavItem({ slug, title }: { slug: string; title: string }) {
  const { page } = useSpace();
  const link = useLink('page:' + slug);
  const here = page.slug === slug;
  const className = here ? 'y-here' : undefined;
  return link.href ? <a {...link} className={className} aria-current={here ? 'page' : undefined}>{title}</a> : <span className={className}>{title}</span>;
}

function Nav({ el }: { el: El }) {
  const { doc } = useSpace();
  return (
    <nav className={'y-nav y-nav-' + str(el.p.face, 'bar')} aria-label="Pages" style={{ fontSize: num(el.p.z, 14, 8, 40) }}>
      {doc.pages.filter((page) => !page.hidden).map((page) => <NavItem key={page.id} slug={page.slug} title={page.title} />)}
    </nav>
  );
}

export function pairs(p: Props, key: string): [string, string][] {
  const list = p[key];
  return Array.isArray(list) ? list.flatMap((row): [string, string][] => (Array.isArray(row) ? [[str(row[0]), str(row[1])]] : [])) : [];
}

function Details({ el }: { el: El }) {
  const owner = useOwner();
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <table className="y-rows"><tbody>
        {pairs(el.p, 'rows').map(([label, value], i) => <tr key={i}><th scope="row">{label}</th><td><OwnText text={fill(value, owner)} /></td></tr>)}
      </tbody></table>
    </Panel>
  );
}

function LinkRow({ label, to }: { label: string; to: string }) {
  const link = useLink(to);
  return link.href ? <a {...link}>{label || to}</a> : <span>{label || to}</span>;
}

function Links({ el }: { el: El }) {
  const owner = useOwner();
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <div className="y-links">{pairs(el.p, 'rows').map(([label, to], i) => <LinkRow key={i} label={label} to={to} />)}</div>
    </Panel>
  );
}

function Counter({ el }: { el: El }) {
  const { doc } = useSpace();
  const friends = useFriends();
  const wall = useWall('everyone');
  const what = str(el.p.what, 'friends');
  const value = what === 'wall' ? wall.data?.length : what === 'pages' ? doc.pages.length : friends.data?.length;
  return (
    <div className="y-counter">
      <span className="y-digits" role="img" aria-label={String(value ?? 0)}>
        {String(value ?? 0).padStart(6, '0').split('').map((digit, i) => <i key={i}>{digit}</i>)}
      </span>
      <span>{str(el.p.t)}</span>
    </div>
  );
}

function Note({ el }: { el: El }) {
  const owner = useOwner();
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><OwnText text={fill(str(el.p.t), owner)} /></div>
    </Panel>
  );
}

const PATTERN_OPTIONS = [
  ['none', 'None'], ['checker', 'Checkers'], ['stripes', 'Stripes'], ['dots', 'Polka dots'], ['stars', 'Stars'], ['hearts', 'Hearts'],
  ['night', 'Night sky'], ['zebra', 'Zebra'], ['leopard', 'Leopard'], ['plaid', 'Plaid'], ['gingham', 'Gingham'], ['skulls', 'Skulls'], ['flowers', 'Flowers'],
] as const;

export const BASICS: WidgetDef[] = [
  {
    type: 'text', label: 'Text', hint: 'Headings, bios, anything', shelf: 'basics', size: [360, 60], min: [40, 12],
    p: { t: 'type something here', z: 24, f: '@body', c: '@text', a: 'left' },
    fields: [
      { k: 't', label: 'Text', kind: 'area' },
      { k: 'art', label: 'Word art', kind: 'art' },
      ...FONT_FIELDS,
      { k: 'c3', label: 'Fade to', kind: 'color', when: (p) => !p.art },
      { k: 'ga', label: 'Fade direction', kind: 'range', min: 0, max: 360, step: 15, when: (p) => !!p.c3 && !p.art },
      { k: 'z', label: 'Size', kind: 'range', min: 8, max: 160, step: 1 },
      { k: 'a', label: 'Align', kind: 'select', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
      { k: 'b', label: 'Bold', kind: 'toggle' },
      { k: 'i', label: 'Italic', kind: 'toggle' },
      { k: 'u', label: 'Underline', kind: 'toggle', style: true },
      { k: 'bg', label: 'Highlight', kind: 'color', style: true },
      { k: 'lh', label: 'Line spacing', kind: 'range', min: 0.7, max: 2.4, step: 0.05, style: true },
      { k: 'ls', label: 'Letter spacing', kind: 'range', min: -3, max: 20, step: 0.5, style: true },
      { k: 'link', label: 'Link', kind: 'link' },
    ],
    render: (el) => <Text el={el} />,
  },
  {
    type: 'image', label: 'Picture', hint: 'A photo or drawing of yours', shelf: 'media', size: [280, 280], ratio: true, min: [16, 16],
    p: { src: '', alt: '', cut: 'none', fit: 'cover' },
    fields: [
      { k: 'src', label: 'Picture', kind: 'image' },
      { k: 'alt', label: 'Describe the picture', kind: 'text', placeholder: 'For people who can’t see the picture' },
      { k: 'cut', label: 'Shape', kind: 'select', options: [['none', 'Square corners'], ['round', 'Rounded'], ['circle', 'Circle'], ['heart', 'Heart'], ['star', 'Star'], ['polaroid', 'Polaroid'], ['tape', 'Taped'], ['stamp', 'Stamp']] },
      { k: 'fit', label: 'Fit', kind: 'select', options: [['cover', 'Fill the shape'], ['contain', 'Show all of the picture']] },
      { k: 'zoom', label: 'Zoom in', kind: 'range', min: 100, max: 400, step: 5 },
      { k: 'px', label: 'Slide across', kind: 'range', min: 0, max: 100, step: 1, when: (p) => p.fit !== 'contain' },
      { k: 'py', label: 'Slide up and down', kind: 'range', min: 0, max: 100, step: 1, when: (p) => p.fit !== 'contain' },
      { k: 'bw', label: 'Border', kind: 'range', min: 0, max: 24, step: 1, style: true },
      { k: 'bc', label: 'Border color', kind: 'color', style: true },
      { k: 'crisp', label: 'Keep pixels sharp', kind: 'toggle', style: true },
      { k: 'bleed', label: 'Stretch across the window', kind: 'toggle' },
      { k: 'link', label: 'Link', kind: 'link' },
    ],
    render: (el) => <Image el={el} />,
  },
  {
    type: 'button', label: 'Button', hint: 'Links to a page or site', shelf: 'basics', size: [200, 56], min: [44, 28],
    p: { t: 'click me', link: '', face: 'gel', c: '@accent', z: 20 },
    fields: [
      { k: 't', label: 'Label', kind: 'text' },
      { k: 'link', label: 'Link', kind: 'link' },
      { k: 'face', label: 'Style', kind: 'select', options: [['gel', 'Gel'], ['bevel', 'Beveled'], ['flat', 'Flat'], ['outline', 'Outline'], ['pixel', 'Pixel']] },
      { k: 'c', label: 'Color', kind: 'color' },
      { k: 'tc', label: 'Text color', kind: 'color', style: true },
      { k: 'f', label: 'Font', kind: 'font', style: true },
      { k: 'z', label: 'Text size', kind: 'range', min: 10, max: 60, step: 1, style: true },
    ],
    render: (el) => <Button el={el} />,
  },
  {
    type: 'shape', label: 'Box or shape', hint: 'A backdrop for other things', shelf: 'basics', size: [320, 200], min: [8, 4],
    p: { kind: 'box', c: '@panel', c2: '@accent2', pattern: 'none', rad: 0, bw: 0, bc: '@border' },
    fields: [
      { k: 'kind', label: 'Shape', kind: 'select', options: [['box', 'Box'], ['themed', 'Theme box'], ['circle', 'Circle'], ['heart', 'Heart'], ['star', 'Star']] },
      { k: 'title', label: 'Title bar text', kind: 'text', when: (p) => p.kind === 'themed' },
      { k: 'c', label: 'Color', kind: 'color', when: (p) => p.kind !== 'themed' },
      { k: 'c3', label: 'Fade to', kind: 'color', when: (p) => p.kind !== 'themed' },
      { k: 'ga', label: 'Fade direction', kind: 'range', min: 0, max: 360, step: 15, when: (p) => p.kind !== 'themed' && !!p.c3 },
      { k: 'pattern', label: 'Pattern', kind: 'select', options: PATTERN_OPTIONS, when: (p) => p.kind !== 'themed' },
      { k: 'c2', label: 'Pattern color', kind: 'color', when: (p) => p.kind !== 'themed' && !!p.pattern && p.pattern !== 'none' },
      { k: 'rad', label: 'Corner rounding', kind: 'range', min: 0, max: 80, step: 1, style: true, when: (p) => p.kind === 'box' },
      { k: 'bw', label: 'Border', kind: 'range', min: 0, max: 24, step: 1, style: true, when: (p) => p.kind === 'box' || p.kind === 'circle' },
      { k: 'bc', label: 'Border color', kind: 'color', style: true, when: (p) => p.kind === 'box' || p.kind === 'circle' },
      { k: 'dash', label: 'Dashed border', kind: 'toggle', style: true, when: (p) => p.kind === 'box' || p.kind === 'circle' },
      { k: 'bleed', label: 'Stretch across the window', kind: 'toggle' },
    ],
    render: (el) => <Shape el={el} />,
  },
  {
    type: 'note', label: 'Text box', hint: 'Words in a box with a title', shelf: 'basics', size: [420, 220], boxed: true, min: [120, 60],
    p: { title: '{name}’s blurbs', t: 'Write whatever you want in here.\n\n**Bold**, *italic*, and [links](https://yourspace.live) work.' },
    fields: [{ k: 'title', label: 'Title', kind: 'text' }, { k: 't', label: 'Text', kind: 'area' }],
    render: (el) => <Note el={el} />,
  },
  {
    type: 'nav', label: 'Page menu', hint: 'Links to all your pages', shelf: 'basics', size: [600, 44], min: [120, 32],
    p: { face: 'bar', z: 14 },
    fields: [
      { k: 'face', label: 'Style', kind: 'select', options: [['bar', 'Bar'], ['tabs', 'Buttons'], ['links', 'Plain links']] },
      { k: 'z', label: 'Text size', kind: 'range', min: 10, max: 32, step: 1 },
    ],
    render: (el) => <Nav el={el} />,
  },
  {
    type: 'links', label: 'Link list', hint: 'Your other places online', shelf: 'basics', size: [300, 240], boxed: true, min: [120, 80],
    p: { title: 'find me at', rows: [['my blog', ''], ['my music', '']] },
    fields: [{ k: 'title', label: 'Title', kind: 'text' }, { k: 'rows', label: 'Links', kind: 'pairs', columns: ['Label', 'Address'] }],
    render: (el) => <Links el={el} />,
  },
  {
    type: 'details', label: 'Details table', hint: 'Status, sign, interests, heroes', shelf: 'basics', size: [340, 300], boxed: true, min: [160, 80],
    p: { title: '{name}’s details', rows: [['Status', 'single and thriving'], ['Zodiac', 'Scorpio'], ['Here for', 'friends'], ['Music', 'all of it'], ['Heroes', 'my mom']] },
    fields: [{ k: 'title', label: 'Title', kind: 'text' }, { k: 'rows', label: 'Rows', kind: 'pairs', columns: ['Label', 'Text'] }],
    render: (el) => <Details el={el} />,
  },
  {
    type: 'sticker', label: 'Sticker', hint: '', shelf: 'hidden', size: [110, 110], ratio: true, min: [16, 8],
    p: { id: 'heart' },
    fields: [{ k: 'id', label: 'Sticker', kind: 'sticker' }, { k: 'c', label: 'Color', kind: 'color' }, { k: 'link', label: 'Link', kind: 'link' }],
    render: (el) => <StickerArt el={el} />,
  },
  {
    type: 'gif', label: 'GIF', hint: '', shelf: 'hidden', size: [120, 120], ratio: true, min: [8, 4],
    p: { src: '', alt: '', fit: 'contain' },
    fields: [{ k: 'alt', label: 'Describe the GIF', kind: 'text' }, { k: 'link', label: 'Link', kind: 'link' }],
    render: (el) => <Image el={el} />,
  },
  {
    type: 'music', label: 'Music player', hint: 'Your profile song', shelf: 'media', size: [320, 76], min: [200, 68],
    p: { src: '', title: '', artist: '', auto: true, loop: true },
    fields: [
      { k: 'src', label: 'Song', kind: 'audio' },
      { k: 'title', label: 'Title', kind: 'text' },
      { k: 'artist', label: 'Artist', kind: 'text' },
      { k: 'auto', label: 'Start when a visitor first taps the page', kind: 'toggle' },
      { k: 'loop', label: 'Repeat', kind: 'toggle' },
    ],
    render: (el) => <Music el={el} />,
  },
  {
    type: 'video', label: 'Video', hint: 'YouTube or a video file', shelf: 'media', size: [420, 236], ratio: true, min: [120, 68],
    p: { src: '' },
    fields: [{ k: 'src', label: 'YouTube link or video address', kind: 'text', placeholder: 'https://youtu.be/…' }],
    render: (el) => <Video el={el} />,
  },
  {
    type: 'marquee', label: 'Scrolling text', hint: 'The marquee tag lives', shelf: 'decor', size: [600, 40], min: [80, 20],
    p: { t: '*.:* WELCOME 2 MY PAGE *:. THX 4 STOPPING BY .:*', z: 20, c: '@accent', bg: '', f: '@title', speed: 5 },
    fields: [
      { k: 't', label: 'Text', kind: 'text' }, ...FONT_FIELDS,
      { k: 'bg', label: 'Background', kind: 'color' },
      { k: 'z', label: 'Size', kind: 'range', min: 10, max: 90, step: 1 },
      { k: 'speed', label: 'Speed', kind: 'range', min: 1, max: 10, step: 1 },
      { k: 'bleed', label: 'Stretch across the window', kind: 'toggle' },
    ],
    render: (el) => <Marquee el={el} />,
  },
  {
    type: 'divider', label: 'Divider', hint: 'Hearts, stars, zebra, rainbow', shelf: 'decor', size: [600, 28], min: [40, 6],
    p: { kind: 'hearts', c: '@accent', c2: '@bg' },
    fields: [
      { k: 'kind', label: 'Style', kind: 'select', options: [['hearts', 'Hearts'], ['stars', 'Stars'], ['diamonds', 'Diamonds'], ['paws', 'Paws'], ['rainbow', 'Rainbow'], ['zebra', 'Zebra'], ['line', 'Line'], ['dashed', 'Dashes'], ['dotted', 'Dots'], ['double', 'Double line'], ['groove', 'Groove']] },
      { k: 'c', label: 'Color', kind: 'color' },
      { k: 'c2', label: 'Second color', kind: 'color', when: (p) => p.kind === 'zebra' },
      { k: 'bleed', label: 'Stretch across the window', kind: 'toggle' },
    ],
    render: (el) => <Divider el={el} />,
  },
  {
    type: 'badge88', label: 'Web button', hint: 'Tiny 88×31 badges', shelf: 'decor', size: [132, 46], ratio: true, min: [60, 20],
    p: { t: 'MADE ON\nYOURSPACE', c: '#4a1d7a', tc: '#8fe800', pattern: 'checker', link: 'https://yourspace.live' },
    fields: [
      { k: 't', label: 'Text', kind: 'area' },
      { k: 'c', label: 'Color', kind: 'color' },
      { k: 'tc', label: 'Text color', kind: 'color' },
      { k: 'pattern', label: 'Pattern', kind: 'select', options: PATTERN_OPTIONS },
      { k: 'link', label: 'Link', kind: 'link' },
    ],
    render: (el) => <Badge88 el={el} />,
  },
  {
    type: 'counter', label: 'Counter', hint: 'Friends or wall posts, on an odometer', shelf: 'decor', size: [220, 76], min: [120, 50],
    p: { what: 'friends', t: 'friends and counting' },
    fields: [
      { k: 'what', label: 'Counts', kind: 'select', options: [['friends', 'Friends'], ['wall', 'Wall posts'], ['pages', 'Pages']] },
      { k: 't', label: 'Caption', kind: 'text' },
    ],
    render: (el) => <Counter el={el} />,
  },
];
