import type { NostrEvent } from '@nostrify/nostrify';
import { useNostr } from '@nostrify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUploadFile } from '@/hooks/useUploadFile';
import { blobServers, fetchBlob } from '@/lib/nsite/blobs';
import { NAMED_SITE_KIND, parseManifest } from '@/lib/nsite/manifest';
import { sanitizeUrl } from '@/lib/urlTemplate';

import { ask } from './ask';
import { assetsIn, getAsset, parseAsset, putAsset } from './assets';
import { DOC_PATH, SITE_ID } from './context';
import { parseDoc, slugify, str, uid, type Props, type SpaceDoc } from './doc';
import { useNeighbors, useSend } from './nostr';
import { DEFAULT_THEME, readSharedTheme, themeTags, type ThemePreset } from './themes';

/**
 * Themes, sticker packs, and layouts passed between people.
 *
 * Themes are Ditto's theme events (kind 36767), with the parts Ditto has no
 * word for in a tag of our own. Sticker packs are NIP-30 emoji sets (kind
 * 30030). Layouts need no event: any published page can be started from,
 * unless its author said no.
 */

const RELAYS = ['wss://relay.ditto.pub/', 'wss://relay.dreamith.to/', 'wss://relay.primal.net/', 'wss://nos.lol/'];
const newest = (events: NostrEvent[]) => [...events].sort((a, b) => b.created_at - a.created_at);
const tag = (event: NostrEvent, name: string) => event.tags.find(([key]) => key === name)?.[1] ?? '';

/* ---- themes ---- */

export interface SharedTheme {
  id: string;
  pubkey: string;
  preset: ThemePreset;
}

export function useSharedThemes() {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['community', 'themes'],
    queryFn: async ({ signal }) => {
      // People often publish the same theme several times while they tune it.
      const seen = new Set<string>();
      return newest(await ask(nostr, RELAYS, [{ kinds: [36767], limit: 120 }], { signal, limit: 7000, after: 1200 })).flatMap((event): SharedTheme[] => {
        const preset = readSharedTheme(event);
        const key = event.pubkey + preset?.theme.name;
        if (!preset || seen.has(key)) return [];
        seen.add(key);
        return [{ id: event.id, pubkey: event.pubkey, preset }];
      });
    },
    staleTime: 5 * 60_000,
  });
}

export function useShareTheme() {
  const send = useSend();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ name, preset }: { name: string; preset: ThemePreset }) =>
      send({ kind: 36767, content: '', tags: [['d', 'ys-' + (slugify(name) || uid())], ...themeTags(name, preset)] }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['community', 'themes'] }),
  });
}

/* ---- sticker packs ---- */

export interface StickerPack {
  id: string;
  title: string;
  pubkey: string;
  stickers: { name: string; url: string }[];
}

export function useStickerPacks() {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['community', 'stickers'],
    queryFn: async ({ signal }) =>
      newest(await ask(nostr, RELAYS, [{ kinds: [30030], limit: 200 }], { signal, limit: 7000, after: 1200 })).flatMap((event): StickerPack[] => {
        const seen = new Set<string>();
        const stickers = event.tags.flatMap(([key, name, link]) => {
          const url = key === 'emoji' ? sanitizeUrl(link) : undefined;
          if (!url || seen.has(url)) return [];
          seen.add(url);
          return [{ name: str(name, 'sticker', 60), url }];
        });
        if (stickers.length < 3) return [];
        return [{ id: event.id, title: (tag(event, 'title') || tag(event, 'name') || tag(event, 'd')).slice(0, 60), pubkey: event.pubkey, stickers: stickers.slice(0, 200) }];
      }),
    staleTime: 10 * 60_000,
  });
}

export function useSharePack() {
  const send = useSend();
  const upload = useUploadFile();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, pics }: { name: string; pics: { ref: string; name: string }[] }) => {
      const tags: string[][] = [];
      const used = new Set<string>();
      for (const pic of pics) {
        const asset = parseAsset(pic.ref);
        const blob = asset && (await getAsset(asset.sha256));
        if (!asset || !blob) continue;
        const url = (await upload.mutateAsync(new File([blob], pic.name + '.' + asset.ext, { type: asset.type }))).find(([key]) => key === 'url')?.[1];
        if (!url) throw new Error('A picture didn’t upload. Try again.');
        let code = slugify(pic.name).replaceAll('-', '_') || 'sticker';
        while (used.has(code)) code += '_2';
        used.add(code);
        tags.push(['emoji', code, url]);
      }
      if (tags.length < 3) throw new Error('A pack needs at least three pictures.');
      return send({ kind: 30030, content: '', tags: [['d', slugify(name) || uid()], ['title', name], ...tags] });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['community', 'stickers'] }),
  });
}

/* ---- layouts ---- */

export interface FoundSpace {
  doc: SpaceDoc;
  servers: string[];
}

/** The document inside a published page's manifest event. */
export function useSpaceIn(event: NostrEvent | undefined) {
  return useQuery({
    queryKey: ['community', 'space', event?.id],
    queryFn: async ({ signal }): Promise<FoundSpace | null> => {
      const manifest = parseManifest(event!, { kind: NAMED_SITE_KIND, pubkey: event!.pubkey, identifier: SITE_ID });
      const entry = manifest.paths.find(({ path }) => path === DOC_PATH);
      const servers = blobServers(manifest).filter((url) => url.startsWith('https://'));
      const bytes = entry && (await fetchBlob(entry.sha256, 'json', servers, signal));
      if (!bytes) return null;
      return { doc: { ...parseDoc(JSON.parse(new TextDecoder().decode(bytes)), DEFAULT_THEME), owner: event!.pubkey }, servers };
    },
    enabled: !!event,
    staleTime: Infinity,
    retry: false,
  });
}

/** One page per person, most recently updated first. */
export function useSharedLayouts(limit: number): { events: NostrEvent[]; isPending: boolean } {
  const { data, isPending } = useNeighbors(80);
  return { events: [...new Map([...(data ?? [])].reverse().map((event) => [event.pubkey, event])).values()].reverse().slice(0, limit), isPending };
}

/**
 * Somebody's page as a starting point for yours.
 *
 * Keeps the look, the arrangement, and the pictures it's made of. Leaves out
 * what's theirs alone: who's in their Top 8, their polls' votes, and where
 * their tips go.
 */
export async function borrowLayout({ doc, servers }: FoundSpace): Promise<SpaceDoc> {
  await Promise.all([...assetsIn(doc).values()].map(async ({ sha256, ext, type }) => {
    if (await getAsset(sha256)) return;
    const bytes = await fetchBlob(sha256, ext, servers);
    if (bytes) await putAsset(sha256, new Blob([bytes], { type }));
  }));
  const own = (type: string, p: Props): Props => {
    if (type === 'top8') return { ...p, people: [] };
    if (type === 'poll') return { ...p, ev: '', evk: '' };
    if (type === 'tips') return { ...p, address: '' };
    return p;
  };
  return {
    ...doc, title: '', description: '', owner: undefined, updated: 0, credit: doc.owner, copy: undefined,
    pages: doc.pages.map((page) => ({ ...page, id: uid(), els: page.els.map((el) => ({ ...el, id: uid(), p: own(el.type, el.p) })) })),
  };
}
