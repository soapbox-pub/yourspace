import { NSchema as n, type NostrEvent, type NostrFilter } from '@nostrify/nostrify';
import { useNostr } from '@nostrify/react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { nip19 } from 'nostr-tools';

import { useAppContext } from '@/hooks/useAppContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { APP_RELAYS } from '@/lib/appRelays';
import { sanitizeUrl } from '@/lib/urlTemplate';

import { ask, type Pool } from './ask';
import { HOME, SITE_ID, useSpace } from './context';
import { CREW, DEMO_ARTICLES, DEMO_NOTES, DEMO_OWNER, DEMO_WALL, demoFriends, type Person } from './demo';
import type { PropValue } from './doc';

/**
 * Everything a widget reads from Nostr, and everything a visitor can write.
 *
 * Reads go to YourSpace's relays plus the ones the page's owner publishes to
 * (NIP-65), so a page is complete even when its owner has never touched
 * YourSpace's relays.
 */

const BASE = APP_RELAYS.relays.filter((relay) => relay.read).map((relay) => relay.url);
/** Asked as well when something about a person is hard to find. */
const WIDE = [...new Set([...APP_RELAYS.relays.map((relay) => relay.url), 'wss://purplepag.es/', 'wss://nos.lol/'])];

const HEX64 = /^[0-9a-f]{64}$/;

const relayUrls = (urls: (string | undefined)[]) =>
  [...new Set(urls.flatMap((url) => {
    try {
      const parsed = new URL(url ?? '');
      return parsed.protocol === 'wss:' ? [parsed.href] : [];
    } catch {
      return [];
    }
  }))];

export interface Outbox {
  read: string[];
  write: string[];
}

export async function fetchOutbox(nostr: Pool, pubkey: string, signal?: AbortSignal): Promise<Outbox> {
  const [event] = await ask(nostr, WIDE, [{ kinds: [10002], authors: [pubkey], limit: 1 }], { signal, limit: 3000, after: 700 });
  const tags = (event?.tags ?? []).filter(([name]) => name === 'r');
  return {
    read: relayUrls(tags.filter(([, , marker]) => marker !== 'write').map(([, url]) => url)).slice(0, 4),
    write: relayUrls(tags.filter(([, , marker]) => marker !== 'read').map(([, url]) => url)).slice(0, 4),
  };
}

export function useOutbox(pubkey: string | undefined) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', 'outbox', pubkey],
    queryFn: ({ signal }) => fetchOutbox(nostr, pubkey!, signal),
    enabled: !!pubkey && HEX64.test(pubkey),
    staleTime: Infinity,
    retry: 1,
  });
}

/** Runs a query about the page's owner, against their relays and ours. */
function useOwnerQuery<T>(key: PropValue[], filters: (owner: string) => NostrFilter[], read: (events: NostrEvent[]) => T, demo: T, enabled = true) {
  const { nostr } = useNostr();
  const { owner, mode } = useSpace();
  const outbox = useOutbox(owner);
  const live = !!owner && mode !== 'thumb';

  const query = useQuery({
    queryKey: ['space', owner, ...key],
    queryFn: async ({ signal }) => {
      const relays = [...new Set([...BASE, ...(outbox.data?.write ?? [])])];
      return read(await ask(nostr, relays, filters(owner!), { signal, limit: 7000, after: 1500 }));
    },
    enabled: live && enabled && !outbox.isPending,
    staleTime: 60_000,
  });
  if (!live) return { data: demo, isPending: false, demo: true as const };
  return { data: query.data, isPending: query.isPending && enabled, demo: false as const };
}

const newest = (events: NostrEvent[]) => [...events].sort((a, b) => b.created_at - a.created_at);

/* ---- people ---- */

export function toPerson(event: NostrEvent): Person {
  const person: Person = { pubkey: event.pubkey, name: shortKey(event.pubkey) };
  const parsed = n.json().pipe(n.metadata()).safeParse(event.content);
  if (!parsed.success) return person;
  const m = parsed.data;
  return {
    ...person,
    name: (m.display_name || m.name || person.name).slice(0, 80),
    about: m.about?.slice(0, 4000),
    picture: sanitizeUrl(m.picture),
    banner: sanitizeUrl(m.banner),
    website: sanitizeUrl(m.website && !/^\w+:/.test(m.website) ? 'https://' + m.website : m.website),
    nip05: m.nip05?.slice(0, 120),
    lud16: m.lud16?.slice(0, 120),
  };
}

export const shortKey = (pubkey: string) =>
  HEX64.test(pubkey) ? nip19.npubEncode(pubkey).slice(0, 10) + '…' : pubkey;

const demoPerson = (pubkey: string) => CREW.find((person) => person.pubkey === pubkey);

/** Names and pictures for a list of people, asked for together and remembered one by one. */
export function usePeople(pubkeys: string[]): Map<string, Person> {
  const { nostr } = useNostr();
  const client = useQueryClient();
  const wanted = [...new Set(pubkeys)].filter((pubkey) => HEX64.test(pubkey)).slice(0, 500);

  const { data } = useQuery({
    queryKey: ['space', 'people', [...wanted].sort().join()],
    queryFn: async ({ signal }) => {
      const known = new Map<string, Person>();
      const missing = wanted.filter((pubkey) => {
        const person = client.getQueryData<Person>(['space', 'person', pubkey]);
        if (person) known.set(pubkey, person);
        return !person;
      });
      const look = async (relays: string[], authors: string[]) => {
        if (!authors.length) return;
        const events = await ask(nostr, relays, [{ kinds: [0], authors, limit: authors.length }], { signal, limit: 5000, after: 800 });
        for (const event of events) {
          const person = toPerson(event);
          known.set(event.pubkey, person);
          client.setQueryData(['space', 'person', event.pubkey], person);
        }
      };
      await look(BASE, missing);
      await look(WIDE.filter((url) => !BASE.includes(url)), missing.filter((pubkey) => !known.has(pubkey)));
      return known;
    },
    enabled: wanted.length > 0,
    staleTime: 10 * 60_000,
    placeholderData: (previous) => previous,
  });

  const people = new Map(data);
  for (const pubkey of pubkeys) {
    if (people.has(pubkey)) continue;
    people.set(pubkey, demoPerson(pubkey) ?? { pubkey, name: shortKey(pubkey) });
  }
  return people;
}

export function usePerson(pubkey: string | undefined): Person {
  const people = usePeople(pubkey ? [pubkey] : []);
  return (pubkey && people.get(pubkey)) || DEMO_OWNER;
}

export function useOwner(): Person {
  const { owner, mode } = useSpace();
  return usePerson(mode === 'thumb' ? undefined : owner);
}

const contacts = (event: NostrEvent | undefined) =>
  [...new Set((event?.tags ?? []).filter(([name, pubkey]) => name === 'p' && HEX64.test(pubkey)).map(([, pubkey]) => pubkey))];

/** Who the owner follows, in the order they followed them. */
export function useFriends() {
  return useOwnerQuery<string[]>(
    ['friends'],
    (owner) => [{ kinds: [3], authors: [owner], limit: 1 }],
    (events) => contacts(newest(events)[0]),
    demoFriends(24).map((person) => person.pubkey),
  );
}

/** The signed-in visitor's own friends. */
export function useMyFriends() {
  const { nostr } = useNostr();
  const { user } = useCurrentUser();
  return useQuery({
    queryKey: ['space', user?.pubkey, 'friends'],
    queryFn: async ({ signal }) => {
      const events = await ask(nostr, WIDE, [{ kinds: [3], authors: [user!.pubkey], limit: 1 }], { signal, limit: 5000, after: 1500 });
      return contacts(newest(events)[0]);
    },
    enabled: !!user,
    staleTime: 60_000,
  });
}

/* ---- wall and comments ---- */

const REPLY_KINDS = [1111];
const isTopLevel = (event: NostrEvent, k: string) => event.tags.some(([name, value]) => name === 'k' && value === k);

/** People the owner has muted in public (NIP-51). Their posts never show. */
function useMuted() {
  return useOwnerQuery<string[]>(['muted'], (owner) => [{ kinds: [10000], authors: [owner], limit: 1 }], (events) => contacts(newest(events)[0]), []);
}

/**
 * Posts on the owner's wall: NIP-22 comments on their profile (kind 0), the
 * same thing Ditto shows as somebody's Wall, so a post on one is on both.
 */
export function useWall(who: 'everyone' | 'friends') {
  const { owner } = useSpace();
  const friends = useFriends();
  const muted = useMuted();
  const query = useOwnerQuery<NostrEvent[]>(
    ['wall'],
    (pubkey) => [{ kinds: REPLY_KINDS, '#A': ['0:' + pubkey + ':'], limit: 200 }],
    (events) => newest(events.filter((event) => isTopLevel(event, '0') && event.content.trim())),
    DEMO_WALL,
  );
  if (query.demo) return query;
  const allowed = new Set([...(friends.data ?? []), owner]);
  const hidden = new Set(muted.data);
  return {
    ...query,
    data: query.data?.filter((event) => !hidden.has(event.pubkey) && (who === 'everyone' || allowed.has(event.pubkey))),
  };
}

export const siteAddress = (owner: string) => '35128:' + owner + ':' + SITE_ID;

/** Comments on one page of the site: NIP-22 comments on the nsite itself, tagged with the page. */
export function useComments(slug: string) {
  const muted = useMuted();
  const query = useOwnerQuery<NostrEvent[]>(
    ['comments'],
    (pubkey) => [{ kinds: REPLY_KINDS, '#A': [siteAddress(pubkey)], limit: 300 }],
    (events) => newest(events.filter((event) => isTopLevel(event, '35128') && event.content.trim())),
    DEMO_WALL.slice(0, 3),
  );
  if (query.demo) return query;
  const hidden = new Set(muted.data);
  return {
    ...query,
    data: query.data?.filter(
      (event) => !hidden.has(event.pubkey) && (event.tags.find(([name]) => name === 'page')?.[1] ?? '') === slug,
    ),
  };
}

/* ---- posts ---- */

const isReply = (event: NostrEvent) => event.tags.some(([name, , , marker]) => name === 'e' && marker !== 'mention');

export function useNotes(limit: number) {
  return useOwnerQuery<NostrEvent[]>(
    ['notes', limit],
    (owner) => [{ kinds: [1], authors: [owner], limit: Math.min(100, limit * 5) }],
    (events) => newest(events.filter((event) => !isReply(event) && event.content.trim())).slice(0, limit),
    DEMO_NOTES.slice(0, limit),
  );
}

export interface Article {
  id: string;
  title: string;
  summary: string;
  image?: string;
  at: number;
  href: string;
}

export function useArticles(limit: number) {
  const read = (events: NostrEvent[]) =>
    newest(events).flatMap((event): Article[] => {
      const get = (name: string) => event.tags.find(([key]) => key === name)?.[1] ?? '';
      const title = get('title').slice(0, 200);
      if (!title) return [];
      const id = HEX64.test(event.pubkey)
        ? nip19.naddrEncode({ kind: 30023, pubkey: event.pubkey, identifier: get('d') })
        : '';
      return [{
        id: event.id, title, summary: get('summary').slice(0, 300), image: sanitizeUrl(get('image')),
        at: Number(get('published_at')) || event.created_at, href: id ? 'https://ditto.pub/' + id : '',
      }];
    }).slice(0, limit);
  return useOwnerQuery<Article[]>(['articles', limit], (owner) => [{ kinds: [30023], authors: [owner], limit: 40 }], read, read(DEMO_ARTICLES));
}

export interface Photo {
  url: string;
  alt: string;
}

const PHOTO = /https:\/\/[^\s"'<>]+\.(?:jpe?g|png|webp|avif)(?:\?[^\s"'<>]*)?/gi;

/** Pictures the owner has posted: picture posts (NIP-68) and photos inside ordinary notes. */
export function usePhotos(limit: number) {
  return useOwnerQuery<Photo[]>(
    ['photos', limit],
    (owner) => [{ kinds: [20], authors: [owner], limit: 40 }, { kinds: [1], authors: [owner], limit: 120 }],
    (events) => {
      const seen = new Map<string, Photo>();
      for (const event of newest(events)) {
        const imeta = event.tags.filter(([name]) => name === 'imeta').flatMap(([, ...fields]) => {
          const get = (key: string) => fields.find((field) => field.startsWith(key + ' '))?.slice(key.length + 1) ?? '';
          return get('m').startsWith('video') ? [] : [{ url: get('url'), alt: get('alt') }];
        });
        const found = event.kind === 20 ? imeta : (event.content.match(PHOTO) ?? []).map((url) => ({ url, alt: '' }));
        for (const { url, alt } of found) {
          const safe = sanitizeUrl(url);
          if (safe && !seen.has(safe)) seen.set(safe, { url: safe, alt: alt || 'Photo' });
        }
      }
      return [...seen.values()].slice(0, limit);
    },
    CREW.map((person) => ({ url: person.picture!, alt: person.name })).slice(0, limit),
  );
}

export interface Mood {
  text: string;
  at: number;
  link?: string;
}

/** NIP-38 status. `general` is the mood; `music` is what a music app says is playing. */
export function useMood(kind: 'general' | 'music') {
  return useOwnerQuery<Mood | null>(
    ['mood', kind],
    (owner) => [{ kinds: [30315], authors: [owner], '#d': [kind], limit: 1 }],
    (events) => {
      const event = newest(events)[0];
      const until = Number(event?.tags.find(([name]) => name === 'expiration')?.[1] ?? Infinity);
      if (!event?.content.trim() || until * 1000 < Date.now()) return null;
      return { text: event.content.slice(0, 300), at: event.created_at, link: sanitizeUrl(event.tags.find(([name]) => name === 'r')?.[1]) };
    },
    kind === 'music' ? { text: 'something emo', at: 1798160000 } : { text: 'feeling spooky', at: 1798160000 },
  );
}

export interface Badge {
  id: string;
  name: string;
  about: string;
  image?: string;
}

/** Badges the owner shows on their profile (NIP-58), kept only when the badge's maker really gave it to them. */
export function useBadges() {
  const { nostr } = useNostr();
  const { owner } = useSpace();
  const profile = useOwnerQuery<NostrEvent | null>(
    ['badges'],
    (pubkey) => [{ kinds: [10008], authors: [pubkey], limit: 1 }, { kinds: [30008], authors: [pubkey], '#d': ['profile_badges'], limit: 1 }],
    (events) => newest(events)[0] ?? null,
    null,
  );
  const event = profile.data;
  const query = useQuery({
    queryKey: ['space', owner, 'badges', event?.id],
    queryFn: async ({ signal }) => {
      const pairs: { a: string; e: string }[] = [];
      event!.tags.forEach(([name, value], i) => {
        const next = event!.tags[i + 1];
        if (name === 'a' && value.startsWith('30009:') && next?.[0] === 'e') pairs.push({ a: value, e: next[1] });
      });
      const shown = pairs.slice(0, 40);
      if (!shown.length) return [];
      const makers = shown.map(({ a }) => a.split(':'));
      const events = await ask(
        nostr, [...BASE, 'wss://relay.damus.io/', 'wss://nos.lol/'],
        [
          { kinds: [30009], authors: [...new Set(makers.map(([, pubkey]) => pubkey))], '#d': [...new Set(makers.map(([, , ...d]) => d.join(':')))] },
          { kinds: [8], ids: shown.map(({ e }) => e) },
        ],
        { signal, limit: 6000, after: 1500 },
      );
      return shown.flatMap(({ a, e }): Badge[] => {
        const [, maker, ...rest] = a.split(':');
        const get = (from: NostrEvent, name: string) => from.tags.find(([key]) => key === name)?.[1] ?? '';
        const badge = events.find((item) => item.kind === 30009 && item.pubkey === maker && get(item, 'd') === rest.join(':'));
        const award = events.find((item) => item.kind === 8 && item.id === e && item.pubkey === maker);
        if (!badge || !award?.tags.some(([name, value]) => name === 'p' && value === owner)) return [];
        return [{
          id: a, name: get(badge, 'name') || rest.join(':'), about: get(badge, 'description').slice(0, 300),
          image: sanitizeUrl(get(badge, 'thumb')) ?? sanitizeUrl(get(badge, 'image')),
        }];
      });
    },
    enabled: !!event,
    staleTime: 10 * 60_000,
  });
  if (profile.demo) {
    return { isPending: false, data: CREW.slice(1).map((person): Badge => ({ id: person.pubkey, name: person.name, about: person.about ?? '', image: person.picture })) };
  }
  return { isPending: profile.isPending || (!!event && query.isPending), data: event ? query.data : [] };
}

/** Everybody with a published page, most recently updated first. */
export function useNeighbors(limit = 60) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', 'neighbors', limit],
    queryFn: async ({ signal }) => {
      const events = await ask(nostr, BASE, [{ kinds: [35128], '#d': [SITE_ID], limit }], { signal, limit: 6000, after: 1200 });
      return newest(events).filter((event) => event.tags.some(([name, path]) => name === 'path' && path === '/yourspace.json'));
    },
    staleTime: 60_000,
  });
}

/* ---- writing ---- */

/** Signs an event as the visitor and sends it where they, YourSpace, and the page's owner will all see it. */
export function useSend() {
  const { nostr } = useNostr();
  const { user } = useCurrentUser();
  const { config } = useAppContext();
  return async (template: { kind: number; content: string; tags: string[][] }, extra: string[] = []): Promise<NostrEvent> => {
    if (!user) throw new Error('Sign in first.');
    const event = await user.signer.signEvent({
      ...template,
      tags: [...template.tags, ['client', 'YourSpace', HOME]],
      created_at: Math.floor(Date.now() / 1000),
    });
    const mine = config.relayMetadata.relays.filter((relay) => relay.write).map((relay) => relay.url);
    await nostr.group(relayUrls([...mine, ...APP_RELAYS.relays.map((relay) => relay.url), ...extra])).event(event, { signal: AbortSignal.timeout(8000) });
    return event;
  };
}

function prepend(client: QueryClient, key: PropValue[], event: NostrEvent) {
  client.setQueryData<NostrEvent[]>(['space', ...key], (list) => [event, ...(list ?? []).filter((item) => item.id !== event.id)]);
}

/** Posts on the owner's wall, or under one page of the site. */
export function usePost(target: 'wall' | 'comments') {
  const send = useSend();
  const client = useQueryClient();
  const { owner, page } = useSpace();
  const outbox = useOutbox(owner);
  return useMutation({
    mutationFn: async (content: string) => {
      if (!owner) throw new Error('This is a sample page, so the wall is just for show.');
      const [kind, address] = target === 'wall' ? ['0', '0:' + owner + ':'] : ['35128', siteAddress(owner)];
      const tags = [
        ['A', address], ['K', kind], ['P', owner],
        ['a', address], ['k', kind], ['p', owner],
        ...(target === 'comments' && page.slug ? [['page', page.slug]] : []),
      ];
      return send({ kind: 1111, content, tags }, outbox.data?.read);
    },
    onSuccess: (event) => prepend(client, [owner!, target], event),
  });
}

/** Asks the network to forget one of the visitor's own posts (NIP-09). */
export function useDelete(target: 'wall' | 'comments') {
  const send = useSend();
  const client = useQueryClient();
  const { owner } = useSpace();
  return useMutation({
    mutationFn: async (event: NostrEvent) => {
      await send({ kind: 5, content: '', tags: [['e', event.id], ['k', String(event.kind)]] });
      return event;
    },
    onSuccess: (event) =>
      client.setQueryData<NostrEvent[]>(['space', owner, target], (list) => list?.filter((item) => item.id !== event.id)),
  });
}

/**
 * Adds or removes a friend.
 *
 * A follow list is one event holding everybody, so writing it from a stale or
 * missing copy would erase the visitor's friends. The newest copy is fetched
 * from every relay first, and an empty answer only counts once several relays
 * have each said they have none.
 */
export function useFriendship(pubkey: string | undefined) {
  const { nostr } = useNostr();
  const { user } = useCurrentUser();
  const { config } = useAppContext();
  const send = useSend();
  const client = useQueryClient();
  const mine = useMyFriends();
  const isFriend = !!pubkey && !!mine.data?.includes(pubkey);

  const change = useMutation({
    mutationFn: async () => {
      if (!user || !pubkey) throw new Error('Sign in first.');
      const relays = relayUrls([...config.relayMetadata.relays.map((relay) => relay.url), ...WIDE]);
      const answers = await Promise.allSettled(
        relays.map((url) => nostr.relay(url).query([{ kinds: [3], authors: [user.pubkey], limit: 1 }], { signal: AbortSignal.timeout(6000) })),
      );
      const answered = answers.flatMap((answer) => (answer.status === 'fulfilled' ? [answer.value] : []));
      const latest = newest(answered.flat())[0] as NostrEvent | undefined;
      if (!latest && answered.length < 3) throw new Error('Your friends list didn’t load, so nothing was changed. Try again in a minute.');

      const has = latest?.tags.some(([name, value]) => name === 'p' && value === pubkey);
      const tags = (latest?.tags ?? []).filter(([name, value]) => name !== 'client' && !(name === 'p' && value === pubkey));
      if (!has) tags.push(['p', pubkey]);
      await send({ kind: 3, content: latest?.content ?? '', tags });
      return contacts({ tags } as NostrEvent);
    },
    onSuccess: (list) => client.setQueryData(['space', user?.pubkey, 'friends'], list),
  });
  return { isFriend, change, ready: !user || !mine.isPending };
}

/**
 * Changes the visitor's own name, picture, or bio.
 *
 * A profile is one event other apps write to as well, so the newest copy is
 * fetched first and everything not being changed is kept.
 */
export function useSaveProfile() {
  const { nostr } = useNostr();
  const { user } = useCurrentUser();
  const { config } = useAppContext();
  const send = useSend();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (edits: { name?: string; about?: string; picture?: string }) => {
      if (!user) throw new Error('Sign in first.');
      const relays = relayUrls([...config.relayMetadata.relays.map((relay) => relay.url), ...WIDE]);
      const answers = await Promise.allSettled(
        relays.map((url) => nostr.relay(url).query([{ kinds: [0], authors: [user.pubkey], limit: 1 }], { signal: AbortSignal.timeout(6000) })),
      );
      const answered = answers.flatMap((answer) => (answer.status === 'fulfilled' ? [answer.value] : []));
      const latest = newest(answered.flat())[0] as NostrEvent | undefined;
      if (!latest && answered.length < 3) throw new Error('Your profile didn’t load, so nothing was changed. Try again in a minute.');

      let profile: Record<string, unknown> = {};
      try {
        profile = JSON.parse(latest?.content || '{}') as Record<string, unknown>;
      } catch {
        // Nothing readable to keep.
      }
      // Some apps show `display_name` first, so an old one would hide the new name.
      if (edits.name !== undefined && profile.display_name) profile.display_name = edits.name;
      return send({ kind: 0, content: JSON.stringify({ ...profile, ...edits }), tags: (latest?.tags ?? []).filter(([name]) => name !== 'client') });
    },
    onSuccess: (event) => {
      client.setQueryData(['space', 'person', event.pubkey], toPerson(event));
      void client.invalidateQueries({ queryKey: ['space', 'people'] });
      void client.invalidateQueries({ queryKey: ['nostr'] });
    },
  });
}

export function useSetMood() {
  const send = useSend();
  const client = useQueryClient();
  const { owner } = useSpace();
  return useMutation({
    mutationFn: (text: string) => send({ kind: 30315, content: text, tags: [['d', 'general']] }),
    onSuccess: (event) => client.setQueryData<Mood | null>(['space', owner, 'mood', 'general'], event.content ? { text: event.content, at: event.created_at } : null),
  });
}
