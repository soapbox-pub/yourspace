import { uid, type El, type Frame, type Page, type Props, type SpaceDoc } from './doc';
import { derive, type Measure } from './layout';
import { THEMES, type ThemePreset } from './themes';
import { widget } from './widgets';

/**
 * Whole pages to start from.
 *
 * Each is laid out for a computer; the phone layout is worked out when the
 * page is opened, the same way it is for a page somebody makes. Text can say
 * {name}, which is filled in with whoever's page it becomes.
 */

type Box = [x: number, y: number, w: number, h: number, r?: number];
type Extra = Pick<El, 'fx' | 'op'>;

const put = (type: string, [x, y, w, h, r]: Box, p: Props = {}, extra: Extra = {}): El => {
  const d: Frame = r ? { x, y, w, h, r } : { x, y, w, h };
  return { id: uid(), type, p: { ...widget(type)?.p, ...p }, d, m: { ...d }, ...extra };
};
const text = (box: Box, t: string, z: number, p: Props = {}, extra: Extra = {}) => put('text', box, { t, z, f: '@title', ...p }, extra);
const stick = (id: string, box: Box, fx?: string, c?: string) => put('sticker', box, c ? { id, c } : { id }, fx ? { fx } : {});
const made = (x: number, y: number) => put('badge88', [x, y, 132, 46]);

export interface Template {
  id: string;
  name: string;
  line: string;
  theme: string;
  build: () => El[];
}

export const TEMPLATES: Template[] = [
  {
    id: 'classic', name: 'Classic 2005', line: 'Two columns, blue bars, and a Top 8', theme: 'classic',
    build: () => [
      put('shape', [0, 0, 960, 58], { c: '#003399', bleed: true }),
      text([20, 12, 560, 34], '{name}’s space', 26, { c: '#ffffff', b: true }),
      made(808, 6),
      put('nav', [0, 58, 960, 34], { face: 'bar', bleed: true }),
      put('profile', [20, 112, 350, 260], { title: '{name}', headline: 'thx 4 stopping by', rows: [['', 'Planet Earth']] }),
      put('mood', [20, 384, 350, 78]),
      put('contact', [20, 474, 350, 132]),
      put('details', [20, 618, 350, 330], { title: '{name}’s interests', rows: [['General', 'burning CDs, long bus rides, being online'], ['Music', 'whatever is on the player'], ['Movies', 'anything with a ghost in it'], ['Books', 'more than I finish'], ['Heroes', 'my grandma']] }),
      put('details', [20, 960, 350, 220]),
      put('badges', [20, 1192, 350, 168]),
      put('network', [390, 112, 550, 70]),
      put('music', [390, 194, 550, 76]),
      put('about', [390, 282, 550, 160], { title: 'About me' }),
      put('note', [390, 454, 550, 118], { title: 'Who I’d like to meet', t: 'People with a homepage. If you still know your first screen name by heart, say hi.' }),
      put('top8', [390, 584, 550, 412]),
      put('wall', [390, 1008, 550, 520], { title: '{name}’s friends’ comments' }),
      put('webring', [20, 1372, 350, 156]),
    ],
  },
  {
    id: 'scene', name: 'Scene queen', line: 'Zebra stripes, hot pink, too many stars', theme: 'scene',
    build: () => [
      put('marquee', [0, 0, 960, 38], { t: '*.:* rawr means i love u in dinosaur *:. add me or whatever .:*', bg: '#ff2d9e', c: '#0a0a0f', bleed: true }),
      text([40, 66, 640, 130, -3], '{name}', 104, { art: 'popup', a: 'left' }),
      text([60, 204, 520, 34, -3], 'xo. dont copy my layout .ox', 24, { c: '@accent2' }),
      stick('skull', [620, 60, 130, 130, 10], 'wiggle'),
      stick('broken', [764, 96, 84, 84, -12]),
      stick('star', [858, 52, 74, 74, 14], 'pulse', '#8fe800'),
      stick('bolt', [874, 154, 60, 60, 18]),
      put('divider', [0, 254, 960, 34], { kind: 'zebra', c: '#ff2d9e', c2: '#0a0a0f', bleed: true }),
      put('profile', [30, 316, 340, 380], { title: 'its ur girl', stack: true, headline: 'sorry for party rocking' }),
      put('music', [30, 712, 340, 76]),
      put('contact', [30, 804, 340, 146], { title: 'hmu' }),
      put('mood', [30, 966, 340, 84]),
      put('top8', [394, 316, 536, 418], { title: 'top 8 (dont cry)', ranked: true }),
      put('photos', [394, 752, 536, 298], { title: 'myspace angles', count: 6, cols: 6 }),
      put('wall', [30, 1072, 900, 460], { title: 'leave me luv', skin: 'theme' }),
      stick('cat', [846, 702, 96, 96, 8], 'bounce', '#8fe800'),
      stick('heart', [4, 664, 64, 64, -16], 'pulse'),
    ],
  },
  {
    id: 'boo', name: 'Boo', line: 'The YourSpace house style', theme: 'boo',
    build: () => [
      stick('rainbow', [640, 20, 260, 135]),
      text([40, 40, 620, 110, -2], '{name}', 92, { art: 'bubble', b: true, i: true }),
      text([48, 150, 560, 40], 'a home page that’s actually mine !!', 28, { b: true, i: true }),
      stick('ghost', [742, 70, 170, 170, 4], 'float'),
      stick('star', [30, 14, 54, 54, -14], 'pulse'),
      put('divider', [0, 214, 960, 40], { kind: 'zebra', c: '#ff2d9e', c2: '#131a3a', bleed: true }),
      put('nav', [40, 274, 880, 46], { face: 'tabs' }),
      put('about', [40, 340, 540, 190], { title: 'hi, i’m {name}' }),
      put('mood', [600, 340, 320, 90], { title: 'right now' }),
      put('addfriend', [600, 446, 320, 84], { z: 22 }),
      put('top8', [40, 550, 540, 408]),
      put('music', [600, 550, 320, 78]),
      put('links', [600, 646, 320, 312]),
      put('wall', [40, 980, 880, 460]),
      stick('bat', [860, 930, 90, 90, -10], 'wiggle'),
      stick('devil', [0, 484, 76, 76, -12]),
      made(414, 1462),
    ],
  },
  {
    id: 'geocities', name: 'Homestead 1998', line: 'Starfield, rainbow lines, hit counter', theme: 'geocities',
    build: () => [
      stick('star', [60, 34, 60, 60], 'spin'),
      stick('star', [840, 34, 60, 60], 'spin'),
      text([140, 30, 680, 80], 'Welcome to {name}’s Homepage!', 50, { art: 'rainbow', b: true, a: 'center' }),
      put('divider', [130, 132, 700, 16], { kind: 'rainbow' }),
      text([180, 160, 600, 60], 'This page is always under construction. Please sign the guestbook before you leave!', 20, { f: '@body', a: 'center' }),
      stick('construction', [90, 146, 80, 80], 'blink'),
      stick('construction', [790, 146, 80, 80], 'blink'),
      put('nav', [130, 240, 700, 40], { face: 'links', z: 20 }),
      put('about', [130, 296, 340, 260], { title: 'Who am I?', fs: 16 }),
      put('photos', [490, 296, 340, 260], { title: 'My photos', count: 6, cols: 3 }),
      put('divider', [130, 574, 700, 16], { kind: 'rainbow' }),
      put('links', [130, 608, 340, 250], { title: 'Cool links' }),
      put('top8', [490, 608, 340, 250], { title: 'My friends’ pages', count: 6, cols: 3, tally: false }),
      put('divider', [130, 876, 700, 16], { kind: 'rainbow' }),
      put('wall', [130, 910, 700, 420], { title: 'Guestbook', fs: 16 }),
      put('counter', [360, 1348, 240, 84], { what: 'wall', t: 'guestbook entries so far' }),
      put('webring', [130, 1446, 700, 130]),
      put('badge88', [198, 1594, 132, 46], { t: 'BEST VIEWED\nWITH EYES', c: '#111111', tc: '#66ffff', link: '' }),
      made(414, 1594),
      put('badge88', [630, 1594, 132, 46], { t: 'POWERED BY\nNOSTR', c: '#7a1fc2', tc: '#ffffff', pattern: 'stripes', link: 'https://nostr.com' }),
    ],
  },
  {
    id: 'desktop', name: 'Desktop 98', line: 'Windows all over the place', theme: 'desktop',
    build: () => [
      stick('disc', [24, 30, 58, 58]), text([10, 92, 88, 20], 'My Music', 13, { f: '@body', a: 'center' }),
      stick('ghost', [24, 134, 58, 58]), text([10, 196, 88, 20], 'boo.exe', 13, { f: '@body', a: 'center' }),
      stick('cassette', [24, 240, 58, 58]), text([10, 302, 88, 20], 'Mixtapes', 13, { f: '@body', a: 'center' }),
      put('profile', [120, 30, 400, 270], { title: '{name}.exe', headline: 'It is now safe to turn off your computer' }),
      put('music', [560, 46, 360, 78]),
      put('about', [540, 146, 390, 220], { title: 'about_me.txt - Notepad' }),
      put('top8', [70, 326, 450, 380], { title: 'C:\\Friends\\Top 8' }),
      put('photos', [550, 392, 380, 300], { title: 'My Pictures', count: 6, cols: 3 }),
      put('wall', [120, 732, 560, 480], { title: 'Guestbook 1.0' }),
      put('contact', [704, 732, 226, 210], { title: 'Address Book' }),
      put('note', [704, 960, 226, 150], { title: 'Error', t: 'Too much personality.\n\nAbort, retry, or add as friend?' }),
      put('nav', [0, 1240, 960, 40], { face: 'bar', bleed: true }),
    ],
  },
  {
    id: 'doll', name: 'Dollhouse', line: 'Gingham, bows, and hearts', theme: 'doll',
    build: () => [
      stick('bow', [400, 18, 160, 120], 'swing'),
      text([130, 130, 700, 100], '{name}', 84, { a: 'center', c: '@accent' }),
      text([230, 228, 500, 30], 'sugar, spice, and a homepage', 21, { f: '@body', a: 'center' }),
      put('divider', [130, 268, 700, 28], { kind: 'hearts' }),
      put('profile', [60, 322, 270, 390], { title: 'about the author', stack: true, online: false }),
      put('about', [360, 322, 540, 170], { title: 'dear diary' }),
      put('mood', [360, 514, 260, 90], { title: 'feeling' }),
      put('addfriend', [644, 526, 256, 66], { z: 20 }),
      put('music', [360, 626, 540, 78]),
      put('top8', [60, 740, 500, 400], { title: 'my favorite people' }),
      put('photos', [590, 740, 310, 400], { title: 'pics', count: 6, cols: 2 }),
      put('wall', [60, 1168, 840, 420], { title: 'sign my slam book' }),
      stick('butterfly', [40, 60, 110, 110, -14], 'float', '#c9a7ff'),
      stick('cherry', [820, 80, 96, 96, 10], 'swing'),
      stick('flower', [856, 686, 80, 80, 12], 'spin'),
      stick('bunny', [18, 1086, 110, 110, -6]),
    ],
  },
  {
    id: 'garage', name: 'Garage band', line: 'Songs, shows, and a guest list', theme: 'garage',
    build: () => [
      text([30, 34, 760, 130, -2], '{name}', 86, { c: '@text' }),
      text([40, 164, 520, 34], 'loud music from a small garage', 22, { f: '@body', c: '@accent2' }),
      put('addfriend', [738, 146, 192, 56], { z: 18 }),
      put('divider', [0, 222, 960, 12], { kind: 'line', c: '@accent', bleed: true }),
      put('nav', [30, 244, 900, 42], { face: 'links', z: 18 }),
      put('music', [30, 304, 560, 84], { title: 'new demo' }),
      put('video', [30, 406, 560, 315]),
      put('details', [616, 304, 314, 250], { title: 'shows', rows: [['Friday', 'My garage, 8 PM'], ['Saturday', 'Your garage, if you ask'], ['Sunday', 'Resting']] }),
      put('links', [616, 572, 314, 250], { title: 'listen', rows: [['Buy the tape', ''], ['Lyrics', ''], ['Book us', '']] }),
      put('about', [30, 740, 560, 170], { title: 'the band' }),
      put('photos', [616, 840, 314, 330], { title: 'from the pit', count: 6, cols: 2 }),
      put('top8', [30, 930, 560, 412], { title: 'bands we like' }),
      put('wall', [30, 1362, 900, 420], { title: 'say something' }),
      stick('flame', [838, 40, 92, 92, 10], 'pulse'),
      stick('skull', [548, 684, 88, 88, -10]),
    ],
  },
  {
    id: 'scrapbook', name: 'Scrapbook', line: 'Tape, polaroids, and crooked paper', theme: 'scrapbook',
    build: () => [
      put('shape', [50, 34, 860, 1500, 0], { c: '#fdf3da', pattern: 'notebook', c2: '#cfe0ea', rad: 6 }),
      text([110, 66, 620, 90, -2], '{name}’s scrapbook', 64, { c: '#5a3a22' }),
      put('profile', [90, 190, 330, 360, -2], { title: 'me!', stack: true, online: false }),
      put('about', [470, 186, 390, 210, 1.5], { title: 'notes to self' }),
      put('mood', [500, 430, 330, 100, -1], { title: 'today' }),
      put('photos', [100, 586, 420, 420, 1.5], { title: 'summer', count: 9, cols: 3 }),
      put('top8', [548, 566, 320, 460, -1.5], { title: 'my people', cols: 2, count: 4 }),
      put('wall', [100, 1050, 760, 440], { title: 'write in my book' }),
      stick('flower', [790, 60, 96, 96, 12], undefined, '#d8573c'),
      stick('butterfly', [430, 500, 84, 84, 16], 'float', '#3f8f84'),
      stick('pin', [668, 536, 54, 54]),
      stick('smiley', [52, 520, 66, 66, -14]),
    ],
  },
  {
    id: 'aqua', name: 'Y2K aqua', line: 'Glossy bubbles and blue sky', theme: 'aqua',
    build: () => [
      text([130, 40, 700, 90], '{name}', 74, { a: 'center', art: 'chrome', b: true }),
      text([230, 134, 500, 28], 'version 2.0', 18, { a: 'center', c: '@text' }),
      put('nav', [130, 178, 700, 44], { face: 'bar' }),
      put('profile', [40, 246, 430, 270], { title: 'user profile', headline: 'be right back' }),
      put('about', [490, 246, 430, 170], { title: 'readme' }),
      put('music', [490, 434, 430, 82]),
      put('top8', [40, 538, 540, 410], { title: 'buddy list' }),
      put('contact', [600, 538, 320, 150], { title: 'connect' }),
      put('blog', [600, 706, 320, 242], { title: 'away messages', pics: false }),
      put('wall', [40, 970, 880, 430], { title: 'inbox' }),
      stick('disc', [50, 44, 110, 110], 'spin'),
      stick('phone', [810, 36, 110, 110, 12], 'wiggle'),
      stick('smiley', [874, 500, 66, 66, 10], 'bounce'),
    ],
  },
  {
    id: 'forest', name: 'Pixel forest', line: 'A cozy cabin for small websites', theme: 'forest',
    build: () => [
      text([60, 40, 840, 84], '{name}’s cabin', 72, { a: 'center', b: true }),
      text([180, 124, 600, 30], 'a small website in the woods. wipe your feet.', 24, { f: '@body', a: 'center' }),
      put('divider', [280, 166, 400, 26], { kind: 'paws', c: '@accent2' }),
      put('nav', [60, 210, 840, 44], { face: 'tabs', z: 18 }),
      put('profile', [60, 278, 260, 400], { title: 'who lives here', stack: true, online: false }),
      put('about', [344, 278, 556, 180], { title: 'by the fire' }),
      put('blog', [344, 476, 556, 330], { title: 'trail notes' }),
      put('mood', [60, 696, 260, 110], { title: 'weather' }),
      put('top8', [60, 826, 420, 400], { title: 'neighbors' }),
      put('wall', [504, 826, 396, 400], { title: 'mailbox' }),
      put('webring', [60, 1246, 840, 130], { title: 'follow the path' }),
      stick('moon', [90, 34, 84, 84], 'float'),
      stick('bat', [794, 40, 90, 90, -8], 'float'),
    ],
  },
  {
    id: 'terminal', name: 'Terminal', line: 'Green text on a black screen', theme: 'terminal',
    build: () => [
      text([40, 36, 880, 80], 'YOURSPACE OS 1.0\nLOGIN: {name}\nPASSWORD: ********', 24, { f: '@body' }),
      put('nav', [40, 146, 880, 40], { face: 'links', z: 20 }),
      put('about', [40, 200, 540, 210], { title: 'cat about.txt' }),
      put('profile', [600, 200, 320, 380], { title: 'whoami', stack: true, headline: '' }),
      put('mood', [40, 426, 540, 90], { title: 'uptime' }),
      put('music', [40, 532, 540, 78]),
      put('top8', [40, 626, 540, 440], { title: 'ls ~/friends', count: 8, tally: false }),
      put('blog', [600, 598, 320, 468], { title: 'tail -f posts', pics: false }),
      put('wall', [40, 1084, 880, 420], { title: 'write' }),
      stick('ghost', [810, 26, 100, 100], 'float'),
    ],
  },
  {
    id: 'goth', name: 'Midnight mass', line: 'Skulls, bats, and blackletter', theme: 'goth',
    build: () => [
      text([80, 44, 800, 120], '{name}', 104, { a: 'center' }),
      text([230, 164, 500, 30], 'the night is young and so am i', 22, { f: '@body', i: true, a: 'center', c: '@link' }),
      put('divider', [280, 206, 400, 24], { kind: 'diamonds' }),
      put('profile', [50, 256, 300, 400], { title: 'the haunted', stack: true, online: false }),
      put('about', [374, 256, 536, 190], { title: 'epitaph', fs: 16 }),
      put('music', [374, 464, 536, 78]),
      put('mood', [374, 560, 536, 96], { title: 'tonight', fs: 16 }),
      put('top8', [50, 676, 536, 420], { title: 'the coven' }),
      put('contact', [610, 676, 300, 230], { title: 'summon' }),
      put('counter', [610, 926, 300, 90], { what: 'friends', t: 'souls collected' }),
      put('addfriend', [610, 1034, 300, 62], { z: 20 }),
      put('wall', [50, 1118, 860, 430], { title: 'guest book of shadows', fs: 15 }),
      stick('bat', [96, 40, 110, 110, -10], 'float'),
      stick('moon', [782, 36, 96, 96], undefined, '#cfc6de'),
      stick('skull', [860, 1076, 84, 84, 10]),
    ],
  },
];

export const themePreset = (id: string): ThemePreset => THEMES.find((preset) => preset.theme.id === id) ?? THEMES[0];

function shell(preset: ThemePreset, els: El[], auto: Page['auto']): SpaceDoc {
  return {
    v: 1, title: '', description: '', updated: 0,
    theme: preset.theme, bg: preset.bg, weather: preset.weather ?? 'none', cursor: preset.cursor ?? '', trail: preset.trail ?? false,
    pages: [{ id: uid(), slug: '', title: 'Home', els, auto }],
  };
}

/** A template as a document, computer layout only. Enough for a preview. */
export function templateDoc(template: Template): SpaceDoc {
  return shell(themePreset(template.theme), template.build(), 'm');
}

/** Measures the text and works out the untouched layout, which makes a document ready to use. */
export function settle(doc: SpaceDoc, measure: Measure): SpaceDoc {
  return {
    ...doc,
    pages: doc.pages.map((page) => {
      if (!page.auto) return page;
      const from = page.auto === 'm' ? 'd' : 'm';
      const els = page.els.map((el) => {
        if (el.type !== 'text' || el[from].hide) return el;
        return { ...el, [from]: { ...el[from], h: measure(el, el[from].w, el[from].s ?? 1) } };
      });
      return derive({ ...page, els }, measure);
    }),
  };
}

export const blankDoc = (phone: boolean): SpaceDoc => shell(themePreset('boo'), [], phone ? 'd' : 'm');

/** What somebody's page looks like before they've made one: the classic layout, filled from their Nostr profile. */
export function starterDoc(): SpaceDoc {
  const doc = templateDoc(TEMPLATES[0]);
  const drop = new Set(['music', 'details', 'note']);
  const [page] = doc.pages;
  // Nothing that would put invented words in a real person's mouth.
  const kept = page.els.filter((el) => !drop.has(el.type)).map((el) => (el.type === 'profile' ? { ...el, p: { ...el.p, headline: '', rows: [], online: false } } : el));
  const move: Record<string, Partial<Frame>> = {
    badges: { y: 618 }, webring: { y: 798 }, about: { y: 194 }, blog: { y: 366 }, top8: { y: 700 }, wall: { y: 1124 },
  };
  const els = [...kept, put('blog', [390, 366, 550, 322])].map((el) => ({ ...el, d: { ...el.d, ...move[el.type] } }));
  return { ...doc, pages: [{ ...page, els }] };
}
