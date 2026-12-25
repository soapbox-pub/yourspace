import { useEffect, useMemo, useRef, useState } from 'react';
import { useNostr } from '@nostrify/react';

import { sanitizeUrl } from '@/lib/urlTemplate';

import { useSpace } from '../context';
import { str, type El } from '../doc';
import { toEmbed, toNostrRef } from '../embeds';
import { useNote } from '../live';
import { runNapplet, useNapplet } from '../napplets';
import { usePerson } from '../nostr';
import { Avatar, Loading, NoteText, Panel, PersonLink, when } from '../parts';
import { frameOrigin, serveFrame } from '../sandbox';
import type { WidgetDef } from './types';

/** Things from elsewhere, each in a frame of its own: mini apps, other sites, and the author's own code. */

/** What stands in for a frame in small previews, where dozens would load at once. */
function Still({ icon, title, note }: { icon: string; title: string; note: string }) {
  return <div className="y-frame-still"><span aria-hidden="true">{icon}</span><b>{title}</b><small>{note}</small></div>;
}

/* ---- mini apps ---- */

function MiniApp({ el }: { el: El }) {
  const { mode, theme, standalone } = useSpace();
  const { nostr } = useNostr();
  const ref = str(el.p.ref);
  const app = useNapplet(mode === 'thumb' ? '' : ref);
  const frame = useRef<HTMLIFrameElement>(null);
  const [failed, setFailed] = useState('');
  const { data } = app;
  const { id } = el;

  useEffect(() => {
    if (!data || !frame.current) return;
    let live = true;
    let stop: (() => void) | undefined;
    runNapplet({
      frame: frame.current, origin: frameOrigin('napplet', data.napplet.sha256 + id), html: data.html, storeKey: data.napplet.ref + id, theme, nostr,
      preludePath: standalone ? '/napplet-prelude.js' : '/viewer/napplet-prelude.js',
    }).then((end) => {
      if (live) stop = end;
      else end();
    }, (error: unknown) => live && setFailed(error instanceof Error ? error.message : 'This mini app didn’t start.'));
    return () => {
      live = false;
      stop?.();
    };
  }, [data, id, theme, nostr, standalone]);

  const title = str(el.p.title) || 'Mini app';
  const body = mode === 'thumb' || !ref
    ? <Still icon="🕹️" title={title} note={ref ? '' : 'Pick one from Mini apps'} />
    : app.error || failed ? <p className="y-quiet">{failed || app.error?.message}</p>
    : !data ? <Loading label={'Starting ' + title + '…'} />
    : <iframe ref={frame} className="y-frame" title={title} sandbox="allow-scripts allow-same-origin allow-popups" />;
  return el.p.bare === true ? <div className="y-fill">{body}</div> : <Panel el={el} title={title} flush>{body}</Panel>;
}

/* ---- other sites ---- */

function Embedded({ el }: { el: El }) {
  const { mode } = useSpace();
  const text = str(el.p.src);
  const post = toNostrRef(text);
  const embed = useMemo(() => (post ? null : toEmbed(text)), [post, text]);
  if (post) return <Post el={el} />;
  if (!text) return <Still icon="🔗" title="Embed anything" note="Paste a link in the settings" />;
  if (!embed) return <Still icon="🤔" title="That link didn’t work" note="Copy the address of the page and try again" />;
  if (mode === 'thumb') return <Still icon="🔗" title={embed.site} note="" />;
  return (
    <iframe
      className="y-frame" src={embed.src} title={str(el.p.title) || embed.site} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation"
      allow="encrypted-media; fullscreen; picture-in-picture; clipboard-write" allowFullScreen
    />
  );
}

function Post({ el }: { el: El }) {
  const { mode } = useSpace();
  const ref = toNostrRef(str(el.p.src));
  const post = useNote(mode === 'thumb' ? null : ref);
  const person = usePerson(post.data?.pubkey);
  const event = post.data;
  const get = (name: string) => event?.tags.find(([key]) => key === name)?.[1] ?? '';
  const title = get('title');
  const image = sanitizeUrl(get('image'));
  return (
    <Panel el={el} title={str(el.p.title)}>
      {post.isPending && <Loading />}
      {!post.isPending && !event && <p className="y-quiet">This post couldn’t be found.</p>}
      {event && (
        <article>
          <PersonLink person={person} className="y-byline"><Avatar person={person} /><span><b>{person.name}</b><br /><small>{when(event.created_at)}</small></span></PersonLink>
          {title && <p style={{ fontSize: '1.3em', fontWeight: 700, margin: '8px 0' }}>{title}</p>}
          {title && image && <img className="y-note-img" src={image} alt="" loading="lazy" />}
          <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 8 }}><NoteText text={title ? get('summary') || event.content.slice(0, 400) : event.content.slice(0, 4000)} /></div>
          {mode === 'view' && <p className="y-small" style={{ marginTop: 8 }}><a href={'https://ditto.pub/' + ref} target="_blank" rel="noopener noreferrer">open on Ditto</a></p>}
        </article>
      )}
    </Panel>
  );
}

/* ---- the author's own code ---- */

function Code({ el }: { el: El }) {
  const { mode, theme } = useSpace();
  const frame = useRef<HTMLIFrameElement>(null);
  const html = str(el.p.html);
  const css = str(el.p.css);
  const js = str(el.p.js);
  const { id } = el;
  const quiet = mode === 'edit' ? 700 : 0;

  useEffect(() => {
    if (mode === 'thumb' || !frame.current || !(html || css || js)) return;
    const node = frame.current;
    let stop: (() => void) | undefined;
    // While somebody's typing, wait for a pause before running it again.
    const timer = setTimeout(() => {
      const origin = frameOrigin('code', id);
      const vars = Object.entries(theme.c).map(([name, value]) => '--' + name + ':' + value).join(';');
      const whole = /<html[\s>]/i.test(html);
      const page = whole ? html
        : '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base target="_blank"><style>:root{' + vars + '}body{margin:0;color:var(--text);font-family:sans-serif}</style><link rel="stylesheet" href="/style.css"></head><body>' + html + '<script src="/script.js"></script></body></html>';
      const served = serveFrame(node, origin, new Map([
        ['/', { type: 'text/html', body: page }], ['/style.css', { type: 'text/css', body: css }], ['/script.js', { type: 'text/javascript', body: js }],
      ]));
      stop = served.stop;
      node.src = origin + '/?' + Date.now().toString(36);
    }, quiet);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [mode, html, css, js, id, theme, quiet]);

  if (mode === 'thumb' || !(html || css || js)) return <Still icon="⌨️" title="Your own code" note="HTML, CSS, and JavaScript" />;
  return <iframe ref={frame} className="y-frame" title={str(el.p.title) || 'Custom code'} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" allow="autoplay; fullscreen" />;
}

export const FRAMES: WidgetDef[] = [
  {
    type: 'embed', label: 'Embed a link', hint: 'Spotify, maps, TikTok, a Nostr post, any site', shelf: 'media', size: [420, 352], min: [120, 60],
    p: { src: '', title: '' },
    fields: [
      { k: 'src', label: 'Link or embed code', kind: 'area', placeholder: 'https://open.spotify.com/…', note: 'Works with YouTube, Spotify, SoundCloud, Bandcamp, Apple Music, TikTok, Instagram, Twitch, Vimeo, Google Maps, Calendar, Forms and Docs, OpenStreetMap, Figma, CodePen, Steam, and Nostr posts. Bandcamp, Google Maps, and Google Calendar need the code from their Share or Embed button. Other sites work if they allow it.' },
      { k: 'title', label: 'Title', kind: 'text' },
    ],
    render: (el) => <Embedded el={el} />,
  },
  {
    type: 'code', label: 'Your own code', hint: 'HTML, CSS, and JavaScript', shelf: 'media', size: [420, 300], min: [40, 20],
    p: { html: '<h1>hello world</h1>\n<p>view source and make me yours</p>', css: 'h1 { color: var(--accent); }', js: '', title: '' },
    fields: [
      { k: 'html', label: 'HTML', kind: 'code' }, { k: 'css', label: 'CSS', kind: 'code' }, { k: 'js', label: 'JavaScript', kind: 'code', note: 'Runs in a sealed frame, so it can’t touch the rest of the page or anyone’s keys. Theme colors are there as var(--accent), var(--text), var(--panel), and so on.' },
      { k: 'title', label: 'Describe what this is', kind: 'text', placeholder: 'For people using a screen reader' },
    ],
    render: (el) => <Code el={el} />,
  },
  {
    type: 'napplet', label: 'Mini app', hint: '', shelf: 'hidden', size: [380, 380], boxed: true, min: [120, 80],
    p: { ref: '', title: '', bare: false },
    fields: [
      { k: 'title', label: 'Title', kind: 'text' },
      { k: 'ref', label: 'Mini app address', kind: 'text', placeholder: 'naddr1…' },
      { k: 'bare', label: 'Hide the box around the app', kind: 'toggle' },
    ],
    render: (el) => <MiniApp el={el} />,
  },
];
