import type { NostrEvent } from '@nostrify/nostrify';
import { useNostr } from '@nostrify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { generateSecretKey, nip19 } from 'nostr-tools';
import { wrapEvent } from 'nostr-tools/nip17';

import { APP_RELAYS } from '@/lib/appRelays';
import { sanitizeUrl } from '@/lib/urlTemplate';

import { ask } from './ask';
import { useSpace } from './context';
import { siteAddress, useOutbox, useSend } from './nostr';

/** Nostr behind the widgets visitors do things with: polls, reactions, shops, events, tips, and the contact form. */

const RELAYS = APP_RELAYS.relays.map((relay) => relay.url);
const HEX = /^[0-9a-f]{64}$/;
const newest = (events: NostrEvent[]) => [...events].sort((a, b) => b.created_at - a.created_at);
const tag = (event: NostrEvent, name: string) => event.tags.find(([key]) => key === name)?.[1] ?? '';

function useRelays(): string[] {
  const { owner } = useSpace();
  const outbox = useOutbox(owner);
  return [...new Set([...RELAYS, ...(outbox.data?.write ?? [])])];
}

/* ---- one post, by address ---- */

export function useNote(ref: string | null) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', 'post', ref],
    queryFn: async ({ signal }): Promise<NostrEvent | null> => {
      const decoded = nip19.decode(ref!);
      const hints = decoded.type === 'nevent' || decoded.type === 'naddr' ? (decoded.data.relays ?? []).filter((url) => url.startsWith('wss://')).slice(0, 3) : [];
      const filter =
        decoded.type === 'note' ? { ids: [decoded.data], limit: 1 }
        : decoded.type === 'nevent' ? { ids: [decoded.data.id], limit: 1 }
        : decoded.type === 'naddr' ? { kinds: [decoded.data.kind], authors: [decoded.data.pubkey], '#d': [decoded.data.identifier], limit: 1 }
        : null;
      if (!filter) return null;
      return newest(await ask(nostr, [...new Set([...RELAYS, 'wss://nos.lol/', ...hints])], [filter], { signal, limit: 7000, after: 1500 }))[0] ?? null;
    },
    enabled: !!ref,
    staleTime: 5 * 60_000,
  });
}

/* ---- polls (NIP-88) ---- */

export function pollTags(options: string[]): string[][] {
  return [
    ...options.map((label, i) => ['option', 'o' + i, label]),
    ...RELAYS.map((url) => ['relay', url]),
    ['polltype', 'singlechoice'],
  ];
}

/** Everyone's latest answer, by option id. */
export function useVotes(pollId: string) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', 'votes', pollId],
    queryFn: async ({ signal }) => {
      const events = await ask(nostr, RELAYS, [{ kinds: [1018], '#e': [pollId], limit: 500 }], { signal, limit: 7000, after: 1500 });
      const votes = new Map<string, string>();
      for (const event of newest(events)) if (!votes.has(event.pubkey)) votes.set(event.pubkey, tag(event, 'response'));
      return votes;
    },
    enabled: HEX.test(pollId),
    staleTime: 30_000,
  });
}

export function useVote(pollId: string) {
  const send = useSend();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (option: string) => send({ kind: 1018, content: '', tags: [['e', pollId], ['response', option]] }),
    onSuccess: (event) =>
      client.setQueryData<Map<string, string>>(['space', 'votes', pollId], (votes) => new Map(votes).set(event.pubkey, tag(event, 'response'))),
  });
}

/* ---- reactions to the page (NIP-25) ---- */

/** Reactions to this site, counted by emoji. A person counts once for each. */
export function useReactions() {
  const { nostr } = useNostr();
  const { owner, mode } = useSpace();
  const relays = useRelays();
  return useQuery({
    queryKey: ['space', owner, 'reactions'],
    queryFn: async ({ signal }) => {
      const events = await ask(nostr, relays, [{ kinds: [7], '#a': [siteAddress(owner!)], limit: 1000 }], { signal, limit: 7000, after: 1500 });
      return newest(events);
    },
    enabled: !!owner && mode !== 'thumb',
    staleTime: 30_000,
  });
}

export function useReact() {
  const send = useSend();
  const client = useQueryClient();
  const { owner } = useSpace();
  const outbox = useOutbox(owner);
  return useMutation({
    mutationFn: (content: string) => {
      if (!owner) throw new Error('This is a sample page.');
      return send({ kind: 7, content, tags: [['a', siteAddress(owner)], ['p', owner], ['k', '35128']] }, outbox.data?.read);
    },
    onSuccess: (event) => client.setQueryData<NostrEvent[]>(['space', owner, 'reactions'], (list) => [event, ...(list ?? [])]),
  });
}

/* ---- shop (NIP-99) and events (NIP-52) ---- */

export interface Listing {
  id: string;
  title: string;
  summary: string;
  image?: string;
  price: string;
  sold: boolean;
  href: string;
}

function price(event: NostrEvent): string {
  const [, amount = '', unit = '', per = ''] = event.tags.find(([name]) => name === 'price') ?? [];
  if (!/^[\d.,]+$/.test(amount)) return '';
  const value = Number(amount.replaceAll(',', ''));
  let text = amount + ' ' + unit;
  if (/^[a-z]{3}$/i.test(unit) && Number.isFinite(value)) {
    try {
      text = new Intl.NumberFormat(undefined, { style: 'currency', currency: unit.toUpperCase(), minimumFractionDigits: value % 1 ? 2 : 0 }).format(value);
    } catch {
      // A made-up currency code. Shown as written.
    }
  }
  return (per ? text + ' a ' + per : text).slice(0, 40);
}

export function useListings(limit: number) {
  const { nostr } = useNostr();
  const { owner, mode } = useSpace();
  const relays = useRelays();
  return useQuery({
    queryKey: ['space', owner, 'listings', limit],
    queryFn: async ({ signal }) =>
      newest(await ask(nostr, relays, [{ kinds: [30402], authors: [owner!], limit: 60 }], { signal, limit: 7000, after: 1500 })).flatMap((event): Listing[] => {
        const title = tag(event, 'title').slice(0, 120);
        if (!title) return [];
        return [{
          id: event.id, title, summary: tag(event, 'summary').slice(0, 200), price: price(event), sold: tag(event, 'status') === 'sold',
          image: sanitizeUrl(tag(event, 'image')),
          href: 'https://ditto.pub/' + nip19.naddrEncode({ kind: 30402, pubkey: event.pubkey, identifier: tag(event, 'd') }),
        }];
      }).slice(0, limit),
    enabled: !!owner && mode !== 'thumb',
    staleTime: 60_000,
  });
}

export interface Happening {
  id: string;
  title: string;
  where: string;
  /** Seconds. */
  start: number;
  allDay: boolean;
  href: string;
}

export function useHappenings(limit: number) {
  const { nostr } = useNostr();
  const { owner, mode } = useSpace();
  const relays = useRelays();
  return useQuery({
    queryKey: ['space', owner, 'happenings', limit],
    queryFn: async ({ signal }) => {
      const events = await ask(nostr, relays, [{ kinds: [31922, 31923], authors: [owner!], limit: 200 }], { signal, limit: 7000, after: 1500 });
      const cutoff = Date.now() / 1000 - 86400;
      return events.flatMap((event): Happening[] => {
        const allDay = event.kind === 31922;
        const raw = tag(event, 'start');
        // A date on its own means that day wherever the reader is.
        const start = allDay ? new Date(raw + 'T00:00:00').getTime() / 1000 : Number(raw);
        const title = (tag(event, 'title') || tag(event, 'name')).slice(0, 140);
        if (!title || !Number.isFinite(start) || start < cutoff) return [];
        return [{
          id: event.id, title, start, allDay, where: tag(event, 'location').slice(0, 140),
          href: 'https://ditto.pub/' + nip19.naddrEncode({ kind: event.kind, pubkey: event.pubkey, identifier: tag(event, 'd') }),
        }];
      }).sort((a, b) => a.start - b.start).slice(0, limit);
    },
    enabled: !!owner && mode !== 'thumb',
    staleTime: 60_000,
  });
}

/* ---- contact form (NIP-17) ---- */

/**
 * Sends the owner a private message from somebody who needn't have an account.
 *
 * It's sealed to the owner's key and sent from a key made for this one message,
 * so only they can read it. It goes where they've said they take messages
 * (kind 10050); without that list there's nowhere to send one.
 */
export function useWriteTo() {
  const { nostr } = useNostr();
  const { owner } = useSpace();
  return useMutation({
    mutationFn: async ({ text, from, title }: { text: string; from: string; title: string }) => {
      if (!owner) throw new Error('This is a sample page, so the form is just for show.');
      const relays = await inboxOf(nostr, owner);
      if (!relays.length) throw new Error('This person hasn’t set up private messages yet.');
      const event = wrapEvent(generateSecretKey(), { publicKey: owner, relayUrl: relays[0] }, text + '\n\nFrom: ' + from + '\nSent from the form on your YourSpace page.', title);
      await nostr.group(relays).event(event as NostrEvent, { signal: AbortSignal.timeout(9000) });
    },
  });
}

async function inboxOf(nostr: ReturnType<typeof useNostr>['nostr'], pubkey: string, signal?: AbortSignal): Promise<string[]> {
  const events = await ask(nostr, [...RELAYS, 'wss://purplepag.es/', 'wss://nos.lol/'], [{ kinds: [10050], authors: [pubkey], limit: 1 }], { signal, limit: 5000, after: 1200 });
  return (newest(events)[0]?.tags ?? []).filter(([name, url]) => name === 'relay' && /^wss:\/\//.test(url ?? '')).map(([, url]) => url).slice(0, 4);
}

/** Whether somebody can receive private messages, for warning them in the editor. */
export function useHasInbox(pubkey: string | undefined) {
  const { nostr } = useNostr();
  return useQuery({
    queryKey: ['space', pubkey, 'inbox'],
    queryFn: async ({ signal }) => (await inboxOf(nostr, pubkey!, signal)).length > 0,
    enabled: !!pubkey,
    staleTime: 5 * 60_000,
  });
}

/* ---- tips ---- */

interface PayInfo {
  callback: string;
  minSendable: number;
  maxSendable: number;
}

/** Asks a Lightning address for an invoice (LNURL-pay). `sats` is a whole number. */
export async function fetchInvoice(address: string, sats: number): Promise<string> {
  const [name, domain] = address.trim().toLowerCase().split('@');
  if (!name || !/^[a-z0-9._+-]+$/.test(name) || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain ?? '')) throw new Error('That Lightning address doesn’t look right.');
  const get = async (url: string) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('The tip jar’s wallet isn’t answering.');
    return response.json() as Promise<unknown>;
  };
  const info = (await get('https://' + domain + '/.well-known/lnurlp/' + name)) as Partial<PayInfo>;
  const callback = sanitizeUrl(info.callback);
  const amount = sats * 1000;
  if (!callback) throw new Error('The tip jar’s wallet isn’t answering.');
  if (amount < (info.minSendable ?? 0) || amount > (info.maxSendable ?? Infinity)) throw new Error('That amount is outside what this wallet takes.');
  const url = new URL(callback);
  url.searchParams.set('amount', String(amount));
  const { pr } = (await get(url.href)) as { pr?: unknown };
  if (typeof pr !== 'string' || !/^ln[a-z0-9]+$/i.test(pr)) throw new Error('The wallet didn’t send an invoice.');
  return pr;
}
