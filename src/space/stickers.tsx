import type { CSSProperties, FC } from 'react';

import { Bolt, BrokenHeart, GlossyHeart, GlossyStar, Note, Rainbow, Skull, Sparkle } from './art';
import { Alien, Bat, Bunny, Cat, DevilHeart, Ghost } from './characters';
import { inkOn } from './color';

type Art = FC<{ color?: string; className?: string; style?: CSSProperties }>;

const INK = '#0c1130';

/** A sticker drawn from one path, in the brand's outline style. */
const outline = (d: string, extra?: (ink: string) => React.ReactNode): Art =>
  function Outline({ color = '#ff2d9e', className, style }) {
    return (
      <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true">
        <path d={d} fill={color} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        {extra?.(inkOn(color))}
      </svg>
    );
  };

const Butterfly = outline(
  'M50 40C42 12 12 6 8 24 5 40 22 50 38 52 20 56 14 78 28 86 40 92 48 74 50 62 52 74 60 92 72 86 86 78 80 56 62 52 78 50 95 40 92 24 88 6 58 12 50 40Z',
  () => <g><path d="M50 34V72" stroke={INK} strokeWidth="7" strokeLinecap="round" /><path d="M48 34Q42 20 36 20M52 34Q58 20 64 20" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" /><g fill="#fff" opacity=".65"><circle cx="24" cy="28" r="6" /><circle cx="76" cy="28" r="6" /><circle cx="32" cy="72" r="5" /><circle cx="68" cy="72" r="5" /></g></g>,
);
const Moon = outline('M66 8C40 10 20 28 20 52 20 76 40 92 62 92 74 92 84 86 90 78 66 82 48 68 48 46 48 30 54 18 66 8Z', () => <path d="M34 42Q30 54 36 66" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".6" />);
const Flower = outline('M50 32C40 6 66 6 58 32 80 18 92 42 66 50 92 58 80 82 58 68 66 94 40 94 50 68 26 82 14 58 40 50 14 42 26 18 50 32Z', () => <circle cx="52" cy="50" r="11" fill="#ffd400" stroke={INK} strokeWidth="4" />);
const Bow = outline('M50 42C36 20 10 20 10 34V68C10 82 36 80 50 58 64 80 90 82 90 68V34C90 20 64 20 50 42Z', () => <><rect x="40" y="38" width="20" height="24" rx="7" fill="#fff8" stroke={INK} strokeWidth="5" /><path d="M20 42Q30 48 38 48M80 42Q70 48 62 48" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>);
const Cherry = outline('M30 56A17 17 0 1 0 30 90 17 17 0 1 0 30 56ZM70 50A17 17 0 1 0 70 84 17 17 0 1 0 70 50Z', () => <><path d="M31 56Q38 24 62 10M70 50Q70 26 62 10" fill="none" stroke="#2c7a2c" strokeWidth="5" strokeLinecap="round" /><path d="M62 10Q82 0 92 16 76 26 62 10Z" fill="#5cc93c" stroke={INK} strokeWidth="4" strokeLinejoin="round" /><g fill="#fff" opacity=".7"><circle cx="24" cy="68" r="4.5" /><circle cx="64" cy="62" r="4.5" /></g></>);
const Lips = outline('M6 48C22 40 32 22 42 24 47 25 48 30 50 30 52 30 53 25 58 24 68 22 78 40 94 48 84 70 68 80 50 80 32 80 16 70 6 48Z', () => <path d="M6 48Q28 46 38 49 50 54 62 49 72 46 94 48 70 56 50 56 30 56 6 48Z" fill="#fff" stroke={INK} strokeWidth="4" strokeLinejoin="round" />);
const Smiley = outline('M50 8A42 42 0 1 0 50 92 42 42 0 1 0 50 8Z', () => <><ellipse cx="37" cy="40" rx="5" ry="9" fill={INK} /><ellipse cx="63" cy="40" rx="5" ry="9" fill={INK} /><path d="M26 58Q50 88 74 58" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" /></>);
const Disc = outline('M50 6A44 44 0 1 0 50 94 44 44 0 1 0 50 6Z', () => <><path d="M50 50 20 18A44 44 0 0 1 50 6ZM50 50 80 82A44 44 0 0 1 50 94Z" fill="#fff" opacity=".45" /><circle cx="50" cy="50" r="14" fill="#fff" stroke={INK} strokeWidth="4" /><circle cx="50" cy="50" r="5" fill={INK} /></>);
const Cassette = outline('M10 22H90Q94 22 94 27V74Q94 79 90 79H10Q6 79 6 74V27Q6 22 10 22Z', () => <><rect x="16" y="30" width="68" height="28" rx="3" fill="#fff" stroke={INK} strokeWidth="4" /><circle cx="33" cy="44" r="7" fill={INK} /><circle cx="67" cy="44" r="7" fill={INK} /><path d="M26 79 32 66H68L74 79" fill="#fff8" stroke={INK} strokeWidth="4" strokeLinejoin="round" /></>);
const Phone = outline('M30 4H70Q76 4 76 10V46H24V10Q24 4 30 4ZM24 52H76V88Q76 96 68 96H32Q24 96 24 88Z', () => <><rect x="32" y="12" width="36" height="25" rx="2" fill="#bff3ff" stroke={INK} strokeWidth="3.5" /><g fill={INK}>{[60, 71, 82].flatMap((y) => [36, 50, 64].map((x) => <circle key={x + '-' + y} cx={x} cy={y} r="3.6" />))}</g></>);
const Flame = outline('M52 4C58 24 82 34 82 62 82 82 68 95 50 95 32 95 18 82 18 64 18 48 28 42 32 28 40 34 42 40 42 46 50 36 54 20 52 4Z', () => <path d="M50 88C40 88 34 80 34 71 34 62 44 58 47 48 56 56 66 62 66 73 66 82 60 88 50 88Z" fill="#ffd400" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />);
const Pin = outline('M50 6C70 6 84 20 84 38 84 60 60 72 50 95 40 72 16 60 16 38 16 20 30 6 50 6Z', () => <circle cx="50" cy="38" r="13" fill="#fff" stroke={INK} strokeWidth="4" />);
const Construction: Art = ({ className, style }) => (
  <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true">
    <rect x="17" y="17" width="66" height="66" rx="5" transform="rotate(45 50 50)" fill="#ffc400" stroke={INK} strokeWidth="5" />
    <circle cx="44" cy="30" r="6" fill={INK} />
    <path d="M44 38 36 54 46 60 40 76M38 50 56 58 66 50M46 60 58 74M60 44 72 62" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M58 76Q68 60 78 72" fill={INK} />
  </svg>
);
const Hole: Art = ({ color = '#ffffff', className, style }) => (
  <svg viewBox="0 0 100 40" className={className} style={style} aria-hidden="true" preserveAspectRatio="none">
    <path d="M2 8 98 2 96 34 6 38Z" fill={color} opacity=".62" /><path d="M2 8 5 13 3 18 7 23 4 29 6 38M98 2 94 9 98 15 94 21 97 28 96 34" fill="none" stroke="#0002" strokeWidth="2" />
  </svg>
);
const Burst: Art = ({ color = '#ffd400', className, style }) => (
  <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true">
    <polygon points={Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 33 : 47; const a = (Math.PI * i) / 12; return (50 + r * Math.cos(a)).toFixed(1) + ',' + (50 + r * Math.sin(a)).toFixed(1); }).join(' ')} fill={color} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
    <text x="50" y="59" textAnchor="middle" transform="rotate(-10 50 50)" fontFamily="'Fira Sans Condensed', Impact, sans-serif" fontWeight="900" fontStyle="italic" fontSize="26" fill={inkOn(color)}>NEW!</text>
  </svg>
);

export interface StickerDef {
  id: string;
  label: string;
  Art: Art;
  /** Colour it comes in. Stickers without one aren't recolourable. */
  color?: string;
  /** Height over width. */
  tall?: number;
}

export const STICKERS: StickerDef[] = [
  { id: 'ghost', label: 'Boo', Art: Ghost },
  { id: 'cat', label: 'Cat', Art: Cat, color: '#b14dff' },
  { id: 'bat', label: 'Bat', Art: Bat },
  { id: 'alien', label: 'Alien', Art: Alien },
  { id: 'devil', label: 'Devil heart', Art: DevilHeart, color: '#ff2d9e' },
  { id: 'bunny', label: 'Bunny', Art: Bunny },
  { id: 'skull', label: 'Skull', Art: Skull },
  { id: 'heart', label: 'Heart', Art: GlossyHeart, color: '#ff2d9e' },
  { id: 'broken', label: 'Broken heart', Art: BrokenHeart, color: '#ff2d9e' },
  { id: 'star', label: 'Star', Art: GlossyStar, color: '#ffd400' },
  { id: 'sparkle', label: 'Sparkle', Art: Sparkle, color: '#ffffff' },
  { id: 'bolt', label: 'Bolt', Art: Bolt, color: '#ffd400' },
  { id: 'note', label: 'Music notes', Art: Note, color: '#b14dff' },
  { id: 'rainbow', label: 'Rainbow', Art: Rainbow, tall: 0.52 },
  { id: 'butterfly', label: 'Butterfly', Art: Butterfly, color: '#7dc8ff' },
  { id: 'moon', label: 'Moon', Art: Moon, color: '#ffe27a' },
  { id: 'flower', label: 'Flower', Art: Flower, color: '#ff8fc4' },
  { id: 'bow', label: 'Bow', Art: Bow, color: '#ff8fc4' },
  { id: 'cherry', label: 'Cherries', Art: Cherry, color: '#e0243f' },
  { id: 'lips', label: 'Lips', Art: Lips, color: '#e0243f' },
  { id: 'smiley', label: 'Smiley', Art: Smiley, color: '#ffd400' },
  { id: 'disc', label: 'Burned CD', Art: Disc, color: '#a9d8ff' },
  { id: 'cassette', label: 'Mixtape', Art: Cassette, color: '#8fe800' },
  { id: 'phone', label: 'Flip phone', Art: Phone, color: '#ff8fc4' },
  { id: 'flame', label: 'Flame', Art: Flame, color: '#ff6a1a' },
  { id: 'pin', label: 'Map pin', Art: Pin, color: '#e0243f' },
  { id: 'burst', label: 'New!', Art: Burst, color: '#ffd400' },
  { id: 'construction', label: 'Under construction', Art: Construction },
  { id: 'tape', label: 'Tape', Art: Hole, color: '#ffe98a', tall: 0.36 },
];

export const sticker = (id: unknown) => STICKERS.find((item) => item.id === id) ?? STICKERS[0];
