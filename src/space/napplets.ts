import type { NostrEvent, NostrFilter } from '@nostrify/nostrify';
import { useNostr } from '@nostrify/react';
import { useQuery } from '@tanstack/react-query';
import { nip19, verifyEvent } from 'nostr-tools';

import { APP_BLOSSOM_SERVERS } from '@/lib/appBlossom';
import { APP_RELAYS } from '@/lib/appRelays';
import { fetchBlob } from '@/lib/nsite/blobs';
import { sanitizeUrl } from '@/lib/urlTemplate';

import { ask, type Pool } from './ask';
import type { Theme } from './doc';
import { serveFrame, toBase64, type FrameFile } from './sandbox';

/**
 * Napplets (NIP-5D): small apps published on Nostr, run inside a page.
 *
 * One is a single HTML file, named in its manifest by hash. It runs in a frame
 * with no origin, no storage, and no network, and reaches the world only
 * through `window.napplet`, which this file answers. What it can get:
 *
 * - `theme`: the page's colours
 * - `storage`: a small private store in the visitor's browser
 * - `resource`: files off the web, fetched for it without cookies
 * - `relay` and `outbox`: reading Nostr
 * - `link`: opening a link in a new tab
 * - `identity`: always "nobody", since visiting a page isn't agreeing to say who you are
 *
 * Nothing here signs anything as the visitor.
 */

export const NAPPLET_KINDS = [5129, 15129, 35129];
const DOMAINS = ['shell', 'theme', 'storage', 'resource', 'relay', 'outbox', 'link', 'identity'];
const HASH = /^[0-9a-f]{64}$/;

export interface Napplet {
  ref: string;
  pubkey: string;
  title: string;
  about: string;
  /** Hash of its one file. */
  sha256: string;
  servers: string[];
  icon?: string;
  requires: string[];
  /** What it says it needs that a page can't give it. */
  missing: string[];
  at: number;
}

export function parseNapplet(event: NostrEvent): Napplet | null {
  const all = (name: string) => event.tags.filter(([key]) => key === name);
  const one = (name: string) => all(name)[0]?.[1]?.trim() ?? '';
  const files = all('x').filter(([, hash, mark]) => HASH.test(hash ?? '') && mark !== 'aggregate');
  const d = one('d');
  if (!NAPPLET_KINDS.includes(event.kind) || files.length !== 1 || (event.kind === 35129 && !d)) return null;
  const requires = [...all('R'), ...all('requires')].map(([, domain]) => domain).filter(Boolean);
  const servers = all('server').flatMap(([, url]) => sanitizeUrl(url) ?? []);
  const icon = one('icon');
  return {
    ref: event.kind === 5129
      ? nip19.neventEncode({ id: event.id, author: event.pubkey, kind: event.kind })
      : nip19.naddrEncode({ kind: event.kind, pubkey: event.pubkey, identifier: d }),
    pubkey: event.pubkey,
    title: (one('title') || d || 'Mini app').slice(0, 80),
    about: event.content.trim().slice(0, 300),
    sha256: files[0][1],
    servers,
    icon: HASH.test(icon) ? (servers[0] ?? APP_BLOSSOM_SERVERS.servers[0]).replace(/\/+$/, '') + '/' + icon : undefined,
    requires,
    missing: requires.filter((domain) => !DOMAINS.includes(domain)),
    at: event.created_at,
  };
}

function filterFor(ref: string): NostrFilter | null {
  try {
    const decoded = nip19.decode(ref.trim().replace(/^nostr:/, ''));
    if (decoded.type === 'naddr' && NAPPLET_KINDS.includes(decoded.data.kind)) {
      const { kind, pubkey, identifier } = decoded.data;
      return { kinds: [kind], authors: [pubkey], ...(identifier ? { '#d': [identifier] } : {}), limit: 1 };
    }
    if (decoded.type === 'nevent' && decoded.data.author) return { kinds: [5129], ids: [decoded.data.id], authors: [decoded.data.author], limit: 1 };
  } catch {
    // Not an identifier.
  }
  return null;
}

const RELAYS = [...new Set([...APP_RELAYS.relays.map((relay) => relay.url), 'wss://nos.lol/'])];

/** One napplet's manifest and its verified file. */
export function useNapplet(ref: string) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['napplet', ref],
    queryFn: async ({ signal }) => {
      const filter = filterFor(ref);
      if (!filter) throw new Error('That isn’t a mini app address.');
      const [event] = await ask(nostr, RELAYS, [filter], { signal, limit: 7000, after: 1200 });
      const napplet = event && verifyEvent(event) ? parseNapplet(event) : null;
      if (!napplet) throw new Error('This mini app couldn’t be found.');
      const bytes = await fetchBlob(napplet.sha256, 'html', [...napplet.servers, ...APP_BLOSSOM_SERVERS.servers].map((url) => url.replace(/\/+$/, '')), signal);
      if (!bytes) throw new Error('This mini app’s file isn’t on any server.');
      return { napplet, html: new TextDecoder().decode(bytes) };
    },
    enabled: !!ref,
    staleTime: Infinity,
    retry: 1,
  });
}

/** Every mini app a page can run, newest first. */
export function useNapplets() {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['napplets'],
    queryFn: async ({ signal }) => {
      const events = await ask(nostr, RELAYS, [{ kinds: [35129], limit: 400 }], { signal, limit: 9000, after: 2000 });
      const seen = new Set<string>();
      return events.sort((a, b) => b.created_at - a.created_at).flatMap((event): Napplet[] => {
        const napplet = parseNapplet(event);
        // The same file is often published again under another name.
        if (!napplet || napplet.missing.length || !napplet.about || seen.has(napplet.sha256)) return [];
        seen.add(napplet.sha256);
        return [napplet];
      });
    },
    staleTime: 10 * 60_000,
  });
}

/* ---- running one ---- */

const CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; " +
  "connect-src 'none'; worker-src 'none'; child-src 'none'; frame-src 'none'; media-src data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

/** The page around a napplet: holds it in a frame with no origin and passes its messages along. */
const HOST = `
const frame = document.createElement('iframe');
frame.setAttribute('sandbox', 'allow-scripts');
frame.style.cssText = 'display:block;border:0;width:100%;height:100%;background:transparent;color-scheme:normal';
let ready = false, count = 0; const waiting = [];
addEventListener('message', (event) => {
  const data = event.data;
  if (event.source === frame.contentWindow) {
    if (data && typeof data === 'object' && typeof data.type === 'string') parent.postMessage({ jsonrpc: '2.0', id: 'nap-' + (++count), method: 'napplet', params: data }, '*');
  } else if (event.source === parent && data && data.method === 'napplet') {
    if (ready) frame.contentWindow.postMessage(data.params, '*'); else waiting.push(data.params);
  }
});
frame.addEventListener('load', () => { ready = true; for (const m of waiting.splice(0)) frame.contentWindow.postMessage(m, '*'); }, { once: true });
Promise.all(['/app.html', '/prelude.js'].map((path) => fetch(path).then((r) => r.text()))).then(([html, prelude]) => {
  const inject = '<meta http-equiv="Content-Security-Policy" content="' + ${JSON.stringify(CSP)} + '"><script>' + prelude.replace(/<\\/script/gi, '<\\\\/script') +
    '\\nglobalThis.NappletShimPrelude.install({ domains: ' + ${JSON.stringify(JSON.stringify(DOMAINS))} + ' });<\\/script>';
  const doctype = /^\\s*<!doctype[^>]*>/i.exec(html);
  frame.srcdoc = doctype ? doctype[0] + inject + html.slice(doctype[0].length) : inject + html;
  document.body.append(frame);
});
`;

let prelude: Promise<string> | undefined;
function loadPrelude(path: string): Promise<string> {
  prelude ??= fetch(path).then((response) => {
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error('The mini app runtime didn’t load.');
    return response.text();
  });
  prelude.catch(() => { prelude = undefined; });
  return prelude;
}

type Message = Record<string, unknown>;
const MAX_FETCH = 5 * 1024 * 1024;
const MAX_STORE = 256 * 1024;

async function fetchFor(url: unknown): Promise<{ blob: string; mime: string }> {
  const safe = sanitizeUrl(String(url));
  if (!safe) throw new Error('unsupported-scheme');
  const response = await fetch(safe, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('not-found');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_FETCH) throw new Error('too-large');
  return { blob: toBase64(bytes), mime: response.headers.get('content-type')?.split(';')[0] || 'application/octet-stream' };
}

const cleanFilters = (value: unknown): NostrFilter[] =>
  (Array.isArray(value) ? value : [value])
    .filter((item): item is NostrFilter => !!item && typeof item === 'object')
    .slice(0, 8)
    .map((filter) => ({ ...filter, limit: Math.min(500, typeof filter.limit === 'number' ? filter.limit : 200) }));

export interface RunOptions {
  frame: HTMLIFrameElement;
  origin: string;
  html: string;
  /** Names its storage, so an update to the app keeps what it saved. */
  storeKey: string;
  theme: Theme;
  nostr: Pool;
  preludePath: string;
}

/** Starts a napplet in a frame. Returns a way to stop it. */
export async function runNapplet({ frame, origin, html, storeKey, theme, nostr, preludePath }: RunOptions): Promise<() => void> {
  const files = new Map<string, FrameFile>([
    ['/', { type: 'text/html', body: '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}</style><body><script src="/host.js"></script>' }],
    ['/host.js', { type: 'text/javascript', body: HOST }],
    ['/app.html', { type: 'text/plain', body: html }],
    ['/prelude.js', { type: 'text/javascript', body: await loadPrelude(preludePath) }],
  ]);
  const subs = new Map<string, AbortController>();
  const key = 'napplet:' + storeKey;
  const store = (): Record<string, string> => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  };
  const colors = { colors: { background: theme.c.panel, text: theme.c.panelText, primary: theme.c.accent }, title: theme.name };

  const handle = async (message: Message) => {
    const type = String(message.type);
    const id = message.id;
    const reply = (body: Message) => { link.send({ type: type + '.result', id, ...body }); };
    const [domain, action] = type.split('.');

    switch (type) {
      case 'shell.ready':
        link.send({ type: 'shell.init', capabilities: { domains: DOMAINS }, services: [] });
        return;
      case 'theme.get':
        return reply({ theme: colors });
      case 'link.open': {
        const url = sanitizeUrl(String(message.url));
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
        return reply(url ? { status: 'opened' } : { status: 'denied', error: 'invalid-url' });
      }
      case 'storage.keys':
        return reply({ keys: Object.keys(store()) });
      case 'storage.get':
        return reply({ value: store()[String(message.key)] ?? null });
      case 'storage.set': {
        const next = JSON.stringify({ ...store(), [String(message.key)]: String(message.value) });
        if (next.length > MAX_STORE) return reply({ error: 'This app has used up its storage.' });
        localStorage.setItem(key, next);
        return reply({});
      }
      case 'storage.remove': {
        const { [String(message.key)]: _gone, ...rest } = store();
        localStorage.setItem(key, JSON.stringify(rest));
        return reply({});
      }
      case 'resource.info':
        return reply({ info: { schemes: [{ scheme: 'https' }] } });
      case 'resource.bytes':
        try {
          return reply({ ...(await fetchFor(message.url)) });
        } catch (error) {
          return void link.send({ type: 'resource.bytes.error', id, error: errorCode(error) });
        }
      case 'resource.bytesMany':
        return reply({
          items: await Promise.all((Array.isArray(message.urls) ? message.urls.slice(0, 40) : []).map(async (url) => {
            try {
              return { url, ok: true, ...(await fetchFor(url)) };
            } catch (error) {
              return { url, ok: false, error: errorCode(error) };
            }
          })),
        });
      case 'relay.query':
      case 'outbox.query': {
        const events = await ask(nostr, RELAYS, cleanFilters(message.filters), { limit: 8000, after: 1200 }).catch(() => []);
        return reply({ events: events.map((event) => ({ event })) });
      }
      case 'outbox.getEvent': {
        const [event] = await ask(nostr, RELAYS, [{ ids: [String(message.eventId)], limit: 1 }], { limit: 6000, after: 800 }).catch(() => []);
        return reply(event ? { result: { event } } : { incomplete: true });
      }
      case 'outbox.resolveRelays':
        return reply({ plan: { relays: RELAYS, source: 'policy' } });
      case 'relay.subscribe':
      case 'outbox.subscribe': {
        const subId = String(message.subId);
        if (subs.size >= 12) return void link.send({ type: domain + '.closed', subId, reason: 'Too many subscriptions.' });
        subs.get(subId)?.abort();
        const stop = new AbortController();
        subs.set(subId, stop);
        try {
          for await (const item of nostr.group(RELAYS).req(cleanFilters(message.filters), { signal: stop.signal })) {
            if (item[0] === 'EVENT') link.send({ type: domain + '.event', subId, result: { event: item[2] } });
            if (item[0] === 'EOSE' && domain === 'relay') link.send({ type: 'relay.eose', subId });
          }
        } catch {
          // Closed by the app or by leaving the page.
        }
        return;
      }
      case 'relay.close':
      case 'outbox.close':
        subs.get(String(message.subId))?.abort();
        subs.delete(String(message.subId));
        return;
      case 'relay.publish':
      case 'relay.publishEncrypted':
      case 'outbox.publish':
        return reply({ ok: false, error: 'Mini apps on a YourSpace page can’t post for visitors.' });
      case 'identity.getPublicKey':
        return reply({ pubkey: '' });
      default:
        if (domain === 'identity' && action) reply({ error: 'not signed in' });
    }
  };

  const link = serveFrame(frame, origin, files, (message) => void handle(message));
  frame.src = origin + '/';
  return () => {
    link.stop();
    subs.forEach((stop) => stop.abort());
  };
}

function errorCode(error: unknown): string {
  const text = error instanceof Error ? error.message : '';
  return ['unsupported-scheme', 'not-found', 'too-large'].includes(text) ? text : 'network-error';
}
