/** Mixes a 6-digit hex colour towards white (`f` > 0) or black (`f` < 0). */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const mix = (v: number) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f));
  const value = (mix((n >> 16) & 255) << 16) | (mix((n >> 8) & 255) << 8) | mix(n & 255);
  return '#' + value.toString(16).padStart(6, '0');
}

export const lighten = (hex: string, f: number) => shade(hex, f);

/** How bright a colour looks, 0 to 1. */
export function brightness(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  const lin = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** Black or white, whichever reads better on `hex`. */
export const inkOn = (hex: string) => (brightness(hex) > 0.36 ? '#14121c' : '#ffffff');

export function contrast(a: string, b: string): number {
  const [hi, lo] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
