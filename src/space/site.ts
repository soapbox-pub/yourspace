import type { NostrEvent, NostrSigner } from '@nostrify/nostrify';
import { useNostr } from '@nostrify/react';
import { useQuery } from '@tanstack/react-query';

import { APP_RELAYS } from '@/lib/appRelays';
import { blobServers, fetchBlob } from '@/lib/nsite/blobs';
import { NAMED_SITE_KIND, parseManifest, type NsiteManifest } from '@/lib/nsite/manifest';
import { manifestTags, uploadSite, type PublishProgress, type SiteFile } from '@/lib/nsite/publish';
import { hexToBase36 } from '@/lib/nsite/subdomain';

import { ask, type Pool } from './ask';
import { assetsIn, getAsset } from './assets';
import { DOC_PATH, HOME, SITE_ID } from './context';
import { parseDoc, str, type Page, type SpaceDoc } from './doc';
import { pollTags } from './live';
import { fetchOutbox } from './nostr';
import { DEFAULT_THEME } from './themes';
import { pollOptions } from './widgets/doing';

/**
 * A page on the network.
 *
 * It's published as an nsite (NIP-5A) named `my-yourspace` under its author's
 * key: the document, the pictures and songs it uses, and a small viewer, so any
 * nsite gateway can serve it with YourSpace out of the picture. YourSpace
 * itself reads the document out of the same nsite. The name is there so that
 * publishing can't replace a website somebody already has at their npub.
 */

export interface PublishedSpace {
  doc: SpaceDoc;
  manifest: NsiteManifest;
  servers: string[];
}

export async function fetchSpace(nostr: Pool, pubkey: string, signal?: AbortSignal): Promise<PublishedSpace | null> {
  const outbox = await fetchOutbox(nostr, pubkey, signal).catch(() => ({ write: [], read: [] }));
  const relays = [...new Set([...APP_RELAYS.relays.map((relay) => relay.url), ...outbox.write])];
  const events = await ask(
    nostr, relays,
    [{ kinds: [NAMED_SITE_KIND], authors: [pubkey], '#d': [SITE_ID], limit: 1 }, { kinds: [10063], authors: [pubkey], limit: 1 }],
    { signal, limit: 8000, after: 1500 },
  );
  const latest = (kind: number) => events.filter((event) => event.kind === kind).sort((a, b) => b.created_at - a.created_at)[0] as NostrEvent | undefined;
  const event = latest(NAMED_SITE_KIND);
  if (!event) return null;

  const manifest = parseManifest(event, { kind: NAMED_SITE_KIND, pubkey, identifier: SITE_ID });
  const entry = manifest.paths.find(({ path }) => path === DOC_PATH);
  if (!entry) return null;
  const own = (latest(10063)?.tags ?? []).filter(([name]) => name === 'server').map(([, url]) => url);
  const servers = blobServers(manifest, own).filter((url) => url.startsWith('https://'));
  const bytes = await fetchBlob(entry.sha256, 'json', servers, signal);
  if (!bytes) throw new Error('This page is published, but the servers holding it aren’t answering.');
  // Whose page it is comes from the signature, whatever the file says.
  const doc = { ...parseDoc(JSON.parse(new TextDecoder().decode(bytes)), DEFAULT_THEME), owner: pubkey };
  return { doc, manifest, servers };
}

export function usePublishedSpace(pubkey: string | undefined) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', pubkey, 'site'],
    queryFn: ({ signal }) => fetchSpace(nostr, pubkey!, signal),
    enabled: !!pubkey,
    staleTime: 60_000,
    retry: 1,
  });
}

export const blossomUrls = (servers: string[]) => (path: string, sha256: string) =>
  servers.map((server) => server.replace(/\/+$/, '') + '/' + sha256 + path.slice(path.lastIndexOf('.')));

export const siteUrl = (pubkey: string) => 'https://' + hexToBase36(pubkey) + SITE_ID + '.nsite.lol/';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The page a gateway serves: titles for link previews, the words for search engines, and the viewer. */
function shellHtml(doc: SpaceDoc, slug: string, name: string): string {
  const page = doc.pages.find((item) => item.slug === slug) ?? doc.pages[0];
  const title = escape(slug ? page.title + ' · ' + doc.title : doc.title);
  const description = escape(doc.description || name + '’s page on YourSpace');
  const words = page.els
    .flatMap((el) => [str(el.p.title), str(el.p.t)])
    .filter(Boolean)
    .map((text) => '<p>' + escape(text.replaceAll('{name}', name)) + '</p>')
    .join('\n');
  const csp = [
    "default-src 'none'", "script-src 'self'", "style-src 'unsafe-inline'", "img-src 'self' https: data: blob:", "media-src 'self' https: blob:",
    "font-src 'self' https: data:", "connect-src 'self' https: wss:", 'frame-src https:', "base-uri 'none'", "form-action 'none'",
  ].join('; ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="content-security-policy" content="${csp}">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${HOME}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="generator" content="YourSpace">
<style>body{margin:0;background:${doc.bg.color}}</style>
</head>
<body>
<div id="yourspace" data-owner="${doc.owner}" data-page="${escape(slug)}"><noscript>${words}</noscript></div>
<script defer src="/yourspace.js"></script>
</body>
</html>
`;
}

/**
 * Signs a Nostr poll for each poll widget that doesn't have one yet, or whose
 * question has changed since. Votes point at the poll's id, so a widget keeps
 * its poll for as long as its words stay the same.
 */
async function openPolls(pages: Page[], signer: NostrSigner, signed: NostrEvent[]): Promise<Page[]> {
  const out: Page[] = [];
  for (const page of pages) {
    const els = [];
    for (const el of page.els) {
      const options = pollOptions(el.p);
      const question = str(el.p.q).trim();
      const key = JSON.stringify([question, options]);
      if (el.type !== 'poll' || !question || options.length < 2 || (el.p.ev && el.p.evk === key)) {
        els.push(el);
        continue;
      }
      const event = await signer.signEvent({ kind: 1068, content: question, tags: [...pollTags(options), ['client', 'YourSpace', HOME]], created_at: Math.floor(Date.now() / 1000) });
      signed.push(event);
      els.push({ ...el, p: { ...el.p, ev: event.id, evk: key } });
    }
    out.push({ ...page, els });
  }
  return out;
}

export interface PublishOptions {
  nostr: Pool;
  signer: NostrSigner;
  pubkey: string;
  name: string;
  servers: string[];
  relays: string[];
  /** Where pictures from an earlier publish can be fetched from again. */
  sources: string[];
  onProgress?: (progress: PublishProgress) => void;
}

export interface PublishResult {
  doc: SpaceDoc;
  /** Relays that took it. */
  accepted: number;
  /** Files no server would store. */
  missing: string[];
}

export async function publishSpace(draft: SpaceDoc, options: PublishOptions): Promise<PublishResult> {
  const { nostr, signer, pubkey, name, servers, sources, onProgress } = options;
  const polls: NostrEvent[] = [];
  const doc: SpaceDoc = { ...draft, owner: pubkey, updated: Math.floor(Date.now() / 1000), pages: await openPolls(draft.pages, signer, polls) };

  const viewer = await fetch('/viewer/yourspace.js');
  const type = viewer.headers.get('content-type') ?? '';
  if (!viewer.ok || type.includes('text/html')) throw new Error('The page viewer didn’t load. Refresh and try again.');

  const text = (path: string, body: string, kind: string): SiteFile => ({ path, blob: new Blob([body], { type: kind }) });
  const files: SiteFile[] = [
    text(DOC_PATH, JSON.stringify(doc), 'application/json'),
    ...doc.pages.map((page) => text(page.slug ? '/' + page.slug + '/index.html' : '/index.html', shellHtml(doc, page.slug, name), 'text/html')),
    text('/404.html', shellHtml(doc, '', name), 'text/html'),
    { path: '/yourspace.js', blob: new Blob([await viewer.arrayBuffer()], { type: 'text/javascript' }) },
  ];

  if (doc.pages.some((page) => page.els.some((el) => el.type === 'napplet'))) {
    const prelude = await fetch('/viewer/napplet-prelude.js');
    if (prelude.ok) files.push({ path: '/napplet-prelude.js', blob: new Blob([await prelude.arrayBuffer()], { type: 'text/javascript' }) });
  }

  const missing: string[] = [];
  for (const [path, ref] of assetsIn(doc)) {
    // Not in this browser means it was added on another device and published from there.
    const bytes = (await getAsset(ref.sha256)) ?? (await fetchBlob(ref.sha256, ref.ext, sources));
    if (bytes) files.push({ path, blob: new Blob([bytes], { type: ref.type }) });
    else missing.push(path);
  }

  const upload = await uploadSite(files, { signer, servers, onProgress });
  const failed = new Set(upload.failed.map(({ path }) => path));
  for (const path of [DOC_PATH, '/index.html', '/yourspace.js']) {
    const reason = upload.failed.find((item) => item.path === path)?.reason;
    if (failed.has(path)) throw new Error('No server would store the page: ' + (reason ?? 'unknown reason') + '.');
  }

  const event = await signer.signEvent({
    kind: NAMED_SITE_KIND,
    content: '',
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['d', SITE_ID], ...(await manifestTags(upload, { title: doc.title, description: doc.description })),
      ['t', 'yourspace'], ['alt', doc.title + ', a homepage made on YourSpace'], ['client', 'YourSpace', HOME],
    ],
  });
  const relays = [...new Set([...options.relays, ...APP_RELAYS.relays.map((relay) => relay.url), 'wss://relay.nsite.lol/'])];
  await Promise.allSettled(polls.map((poll) => nostr.group(relays).event(poll, { signal: AbortSignal.timeout(8000) })));
  const sent = await Promise.allSettled(relays.map((url) => nostr.relay(url).event(event, { signal: AbortSignal.timeout(8000) })));
  const accepted = sent.filter((result) => result.status === 'fulfilled').length;
  if (!accepted) throw new Error('No relay accepted the page. Check your connection and try again.');

  return { doc, accepted, missing: [...missing, ...upload.failed.map(({ path }) => path)] };
}
