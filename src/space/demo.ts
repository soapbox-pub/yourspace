import type { NostrEvent } from '@nostrify/nostrify';

/**
 * The crew: sample people and posts for a page with nobody signed in to it,
 * which is every theme preview and the editor before you log in.
 */

export interface Person {
  pubkey: string;
  name: string;
  about?: string;
  picture?: string;
  banner?: string;
  website?: string;
  nip05?: string;
  lud16?: string;
}

const crew = (id: string, name: string, about: string): Person => ({
  pubkey: 'demo:' + id, name, about, picture: '/crew/' + id + '.svg',
});

export const CREW: Person[] = [
  crew('ghost', 'boo', 'just a ghost with a homepage. i like haunted houses, burned CDs, and leaving comments at 2am. thx 4 stopping by !!'),
  crew('cat', 'mittenz', 'nap champion'),
  crew('bat', 'batty', 'nocturnal'),
  crew('alien', 'zorp', 'not from around here'),
  crew('devil', 'lil devil', 'heartbreaker'),
  crew('bunny', 'hopscotch', 'one ear up, one ear down'),
  crew('skull', 'skelly', 'dead inside, cute outside'),
];

export const DEMO_OWNER = CREW[0];

/** Enough sample friends to fill any widget. */
export const demoFriends = (count: number): Person[] =>
  Array.from({ length: count }, (_, i) => CREW[(i % (CREW.length - 1)) + 1]);

const post = (n: number, who: string, kind: number, content: string, daysAgo: number, tags: string[][] = []): NostrEvent => ({
  id: 'demo' + n, pubkey: 'demo:' + who, kind, content, tags, sig: '',
  created_at: 1798160000 - Math.round(daysAgo * 86400),
});

export const DEMO_WALL = [
  post(1, 'cat', 1111, 'thx 4 the add !! ur page is so cute', 0.1),
  post(2, 'devil', 1111, 'why am i not #1 in ur top 8. we need 2 talk', 0.6),
  post(3, 'alien', 1111, 'GREETINGS. your glitter has been observed from orbit', 1.4),
  post(4, 'bunny', 1111, 'hiii just hopping by 2 show some love', 2.2),
  post(5, 'skull', 1111, 'this song slaps', 3),
];

export const DEMO_NOTES = [
  post(11, 'ghost', 1, 'updated my page again. moved one sticker 4 pixels to the left. it’s perfect now', 0.2),
  post(12, 'ghost', 1, 'who wants to be in my top 8? spots are limited and i am very dramatic about it', 1.1),
  post(13, 'ghost', 1, 'new song on the page. turn ur speakers up', 2.5),
  post(14, 'ghost', 1, 'boo', 4),
];

export const DEMO_ARTICLES = [
  post(21, 'ghost', 30023, '', 2, [['title', 'How I learned to stop scrolling and love my homepage'], ['summary', 'A short history of haunting the web.']]),
  post(22, 'ghost', 30023, '', 9, [['title', 'Ranking every haunted house I have lived in'], ['summary', 'Number four has mice, and I respect the mice.']]),
];
