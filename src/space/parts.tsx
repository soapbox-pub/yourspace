import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { nip19 } from 'nostr-tools';

import { sanitizeUrl } from '@/lib/urlTemplate';

import { localAssetUrl, parseAsset } from './assets';
import { HOME, useSpace } from './context';
import type { Person } from './demo';
import { color, str, type El } from './doc';
import { usePeople } from './nostr';

/** Pieces the widgets are made of. Styled by `space.css`, which also ships with published pages. */

/** Asks the visitor to sign in. The app opens its dialog; a published copy uses the browser extension. */
export const SignInContext = createContext<() => void>(() => {});
export const useSignIn = () => useContext(SignInContext);

/* ---- pictures ---- */

/** The address of something in the document: a file it carries, a sample picture, or an https link. */
export function useMedia(value: unknown): { src?: string; onError: () => void } {
  const { assetUrls } = useSpace();
  const ref = parseAsset(value);
  const [state, setState] = useState<{ key: string; local?: string; ready: boolean; tried: number }>({ key: '', ready: false, tried: 0 });
  const key = ref?.path ?? '';
  const sha256 = ref?.sha256;

  useEffect(() => {
    if (!sha256) return;
    let live = true;
    void localAssetUrl(sha256).then((local) => live && setState({ key, local, ready: true, tried: 0 }));
    return () => { live = false; };
  }, [key, sha256]);

  const onError = () => setState((now) => (now.key === key ? { ...now, tried: now.tried + 1 } : now));
  if (!ref) {
    const text = str(value);
    return { src: /^\/crew\/[a-z]+\.svg$/.test(text) ? text : sanitizeUrl(text), onError: () => {} };
  }
  if (state.key !== key || !state.ready) return { onError };
  const options = [...(state.local ? [state.local] : []), ...assetUrls(ref.path, ref.sha256)];
  return { src: options[state.tried], onError };
}

export function Pic({ src, alt = '', className, style }: { src: unknown; alt?: string; className?: string; style?: React.CSSProperties }) {
  const media = useMedia(src);
  if (!media.src) return <span className={'y-nopic ' + (className ?? '')} style={style} />;
  return <img src={media.src} alt={alt} className={className} style={style} onError={media.onError} loading="lazy" draggable={false} />;
}

export function Avatar({ person, className }: { person: Person; className?: string }) {
  const [broken, setBroken] = useState('');
  const src = person.picture;
  if (src && broken !== src) {
    return <img className={'y-avatar ' + (className ?? '')} src={src} alt="" loading="lazy" draggable={false} onError={() => setBroken(src)} />;
  }
  return <span className={'y-avatar y-avatar-none ' + (className ?? '')} aria-hidden="true">{person.name.charAt(0).toUpperCase() || '?'}</span>;
}

/* ---- links ---- */

export function profileHref(pubkey: string, standalone: boolean): string | undefined {
  if (!/^[0-9a-f]{64}$/.test(pubkey)) return undefined;
  return (standalone ? HOME : '') + '/' + nip19.npubEncode(pubkey);
}

export function PersonLink({ person, className, children }: { person: Person; className?: string; children: ReactNode }) {
  const { mode, standalone } = useSpace();
  const href = mode === 'view' ? profileHref(person.pubkey, standalone) : undefined;
  if (!href) return <span className={className}>{children}</span>;
  return <a className={className} href={href} title={person.name}>{children}</a>;
}

/** Plenty of old sites never got a certificate. A link out can go there, though nothing is ever loaded from one. */
function plainHttp(text: string): string | undefined {
  if (!/^http:\/\//i.test(text)) return undefined;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Where a link on the page goes: `page:slug` for another page of the site,
 * `popup:slug` for the same in a window over this one, a
 * Nostr identifier for somebody's YourSpace, or an ordinary address.
 */
export function useLink(target: unknown): { href?: string; onClick?: (event: React.MouseEvent) => void; target?: string; rel?: string } {
  const { mode, go, popup, doc, standalone } = useSpace();
  const text = str(target).trim();
  if (mode !== 'view' || !text) return {};
  if (text.startsWith('page:')) {
    const slug = text.slice(5);
    if (!doc.pages.some((page) => page.slug === slug)) return {};
    return { href: '#' + slug, onClick: (event) => { event.preventDefault(); go(slug); } };
  }
  if (text.startsWith('popup:')) {
    const slug = text.slice(6);
    if (!popup || !doc.pages.some((page) => page.slug === slug)) return {};
    return { href: '#' + slug, onClick: (event) => { event.preventDefault(); popup(slug); } };
  }
  if (/^(nostr:)?n(pub|profile)1[a-z0-9]+$/.test(text)) return { href: (standalone ? HOME : '') + '/' + text.replace(/^nostr:/, '') };
  if (/^(mailto|lightning):[^\s<>"]+$/i.test(text)) return { href: text };
  const href = plainHttp(text) ?? sanitizeUrl(/^[a-z]+:/i.test(text) ? text : 'https://' + text);
  return href ? { href, target: '_blank', rel: 'noopener noreferrer' } : {};
}

/* ---- text ---- */

const TOKEN = /(https:\/\/[^\s<>"]+)|(?:nostr:)?(n(?:pub|profile|ote|event|addr)1[02-9ac-hj-np-z]{20,})|(#[\p{N}_]*\p{L}[\p{L}\p{N}_]*)/giu;
const IMAGE = /\.(jpe?g|png|gif|webp|avif)(\?.*)?$/i;

/** A Nostr post's text: links, mentions, hashtags, and pictures. Everything else stays plain text. */
export function NoteText({ text, media = true }: { text: string; media?: boolean }) {
  const { mode, standalone } = useSpace();
  const parts: { kind: string; value: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > last) parts.push({ kind: 'text', value: text.slice(last, match.index) });
    parts.push({ kind: match[1] ? 'url' : match[2] ? 'nip19' : 'tag', value: match[1] ?? match[2] ?? match[3] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last) });

  const mentioned = parts.flatMap(({ kind, value }) => {
    const pubkey = kind === 'nip19' ? decodePerson(value) : null;
    return pubkey ? [pubkey] : [];
  });
  const people = usePeople(mentioned);

  return (
    <>
      {parts.map(({ kind, value }, i) => {
        if (kind === 'url') {
          const href = sanitizeUrl(value.replace(/[.,;:!?)]+$/, ''));
          if (!href) return value;
          if (IMAGE.test(href)) return media ? <img key={i} className="y-note-img" src={href} alt="" loading="lazy" draggable={false} /> : null;
          const label = href.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
          return <a key={i} href={mode === 'view' ? href : undefined} target="_blank" rel="noopener noreferrer">{label.length > 36 ? label.slice(0, 34) + '…' : label}</a>;
        }
        if (kind === 'nip19') {
          const pubkey = decodePerson(value);
          const href = pubkey ? profileHref(pubkey, standalone) : 'https://ditto.pub/' + value;
          return <a key={i} href={mode === 'view' ? href : undefined}>{pubkey ? '@' + people.get(pubkey)?.name : 'this post'}</a>;
        }
        if (kind === 'tag') return <a key={i} href={mode === 'view' ? 'https://ditto.pub/t/' + encodeURIComponent(value.slice(1)) : undefined} target="_blank" rel="noopener noreferrer">{value}</a>;
        return <span key={i}>{value}</span>;
      })}
    </>
  );
}

function decodePerson(value: string): string | null {
  try {
    const decoded = nip19.decode(value);
    if (decoded.type === 'npub') return decoded.data;
    if (decoded.type === 'nprofile') return decoded.data.pubkey;
  } catch {
    // Not a real identifier; shown as a plain link.
  }
  return null;
}

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  link?: string;
}

/** The author's own text, with `**bold**`, `*italic*`, and `[words](link)`. */
export function parseSpans(text: string): Span[] {
  const spans: Span[] = [];
  let last = 0;
  for (const match of text.matchAll(/\*\*(.+?)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
    if (match.index > last) spans.push({ text: text.slice(last, match.index) });
    if (match[1]) spans.push({ text: match[1], bold: true });
    else if (match[2]) spans.push({ text: match[2], italic: true });
    else spans.push({ text: match[3], link: match[4] });
    last = match.index + match[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last) });
  return spans;
}

function SpanLink({ to, children }: { to: string; children: ReactNode }) {
  return <a {...useLink(to)} style={{ textDecoration: 'underline' }}>{children}</a>;
}

export function OwnText({ text }: { text: string }) {
  return (
    <>
      {parseSpans(text).map((span, i) => {
        if (span.link) return <SpanLink key={i} to={span.link}>{span.text}</SpanLink>;
        if (span.bold) return <b key={i}>{span.text}</b>;
        if (span.italic) return <i key={i}>{span.text}</i>;
        return <span key={i}>{span.text}</span>;
      })}
    </>
  );
}

/** `{name}` in anything the author types becomes their name. */
export const fill = (text: string, person: Person) => text.replaceAll('{name}', person.name);

const pad = (value: number) => String(value).padStart(2, '0');

/** Dates the way a 2005 page wrote them. */
export function when(seconds: number): string {
  const d = new Date(seconds * 1000);
  const hour = d.getHours() % 12 || 12;
  return d.getMonth() + 1 + '/' + d.getDate() + '/' + d.getFullYear() + ' ' + hour + ':' + pad(d.getMinutes()) + ' ' + (d.getHours() < 12 ? 'AM' : 'PM');
}

/* ---- boxes ---- */

/** The box around a widget, drawn in the theme's style unless the widget picked its own. */
export function Panel({ el, title, extra, children, flush }: { el: El; title?: string; extra?: ReactNode; children: ReactNode; flush?: boolean }) {
  const { theme } = useSpace();
  const own = str(el.p.skin);
  const look = own && own !== 'theme' ? own : theme.panel;
  const set = (name: string, value: unknown) => {
    const picked = color(value, theme);
    return picked ? { [name]: picked } : {};
  };
  const style = {
    ...set('--panel', el.p.cPanel), ...set('--panel-text', el.p.cText), ...set('--head', el.p.cHead),
    ...set('--head-text', el.p.cHeadText), ...set('--own-head-text', el.p.cHeadText), ...set('--border', el.p.cBorder),
    ...(typeof el.p.fs === 'number' ? { fontSize: el.p.fs + 'px' } : {}),
  } as React.CSSProperties;
  const heading = title?.trim();
  return (
    <section className={'y-panel y-look-' + look} style={style}>
      {heading && el.p.noHead !== true && (
        <header className="y-head">
          <span className="y-head-text">{heading}</span>
          {look === 'window' && <span className="y-win" aria-hidden="true"><i>_</i><i>□</i><i>×</i></span>}
          {extra}
        </header>
      )}
      <div className={flush ? 'y-body y-flush' : 'y-body'}>{children}</div>
    </section>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [host] = useState(() => document.querySelector('.y-root') as HTMLElement | null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      before?.focus?.();
    };
  }, [onClose]);
  // Rendered outside the scaled canvas, but with its colours and fonts.
  const vars = host?.style.cssText;
  return createPortal(
    <div ref={(node) => { if (node && vars) node.style.cssText = vars; }} className="y-vars y-modal" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={box} className={wide ? 'y-modal-box y-wide' : 'y-modal-box'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="y-modal-head">
          <span>{title}</span>
          <button type="button" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="y-modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <p className="y-quiet" role="status">{label}</p>;
}
