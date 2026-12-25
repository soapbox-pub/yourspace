import { nip19 } from 'nostr-tools';

/**
 * Turning a pasted link, or a site's embed code, into a frame.
 *
 * Addresses are rebuilt from the parts that matter wherever a site's format is
 * known. Anything else falls through to a frame of the page itself, which works
 * when the site allows it.
 */

export interface Embed {
  site: string;
  src: string;
  /** Height that suits it at a common width. Left out when it should fill the box. */
  tall?: number;
}

type Maker = (url: URL, path: string[]) => Embed | null;

const id = (value: string | undefined | null, pattern = /^[\w-]+$/) => (value && pattern.test(value) ? value : null);

const SITES: [RegExp, Maker][] = [
  [/(^|\.)youtube(-nocookie)?\.com$|^youtu\.be$/, (url, path) => {
    const list = id(url.searchParams.get('list'));
    const video = id(url.hostname === 'youtu.be' ? path[0] : url.searchParams.get('v') ?? (['embed', 'shorts', 'live'].includes(path[0]) ? path[1] : null));
    if (video && video !== 'videoseries') return { site: 'YouTube', src: 'https://www.youtube-nocookie.com/embed/' + video + (list ? '?list=' + list : '') };
    return list ? { site: 'YouTube', src: 'https://www.youtube-nocookie.com/embed/videoseries?list=' + list } : null;
  }],
  [/(^|\.)vimeo\.com$/, (_, path) => {
    const video = path.find((part) => /^\d+$/.test(part));
    return video ? { site: 'Vimeo', src: 'https://player.vimeo.com/video/' + video } : null;
  }],
  [/^open\.spotify\.com$/, (_, path) => {
    const parts = path.filter((part) => part !== 'embed' && !part.startsWith('intl-'));
    const kind = ['track', 'album', 'playlist', 'artist', 'episode', 'show'].includes(parts[0]) && parts[0];
    const key = id(parts[1]);
    return kind && key ? { site: 'Spotify', src: 'https://open.spotify.com/embed/' + kind + '/' + key, tall: kind === 'track' ? 152 : 352 } : null;
  }],
  [/(^|\.)soundcloud\.com$/, (url) => ({
    site: 'SoundCloud', tall: 166,
    src: url.hostname === 'w.soundcloud.com' ? url.href : 'https://w.soundcloud.com/player/?visual=false&url=' + encodeURIComponent('https://soundcloud.com' + url.pathname),
  })],
  [/(^|\.)bandcamp\.com$/, (url) => (url.pathname.startsWith('/EmbeddedPlayer') ? { site: 'Bandcamp', src: url.href, tall: 472 } : null)],
  [/^(embed\.)?music\.apple\.com$/, (url) => ({ site: 'Apple Music', src: 'https://embed.music.apple.com' + url.pathname + url.search, tall: url.searchParams.has('i') ? 175 : 450 })],
  [/(^|\.)twitch\.tv$/, (_, path) => {
    const key = id(path[0] === 'videos' ? path[1] : path[0]);
    if (!key) return null;
    return { site: 'Twitch', src: 'https://player.twitch.tv/?' + (path[0] === 'videos' ? 'video=' : 'channel=') + key + '&autoplay=false&parent=' + location.hostname };
  }],
  [/(^|\.)tiktok\.com$/, (_, path) => {
    const video = path.find((part) => /^\d{15,}$/.test(part));
    return video ? { site: 'TikTok', src: 'https://www.tiktok.com/embed/v2/' + video, tall: 740 } : null;
  }],
  [/(^|\.)instagram\.com$/, (_, path) => {
    const at = path.findIndex((part) => ['p', 'reel', 'tv'].includes(part));
    const key = at >= 0 ? id(path[at + 1]) : null;
    return key ? { site: 'Instagram', src: 'https://www.instagram.com/' + path[at] + '/' + key + '/embed', tall: 640 } : null;
  }],
  [/^calendar\.google\.com$/, (url) => (url.pathname.includes('/embed') ? { site: 'Google Calendar', src: url.href } : null)],
  [/^docs\.google\.com$/, (url, path) => {
    if (path[0] === 'forms') return { site: 'Google Forms', src: 'https://docs.google.com' + url.pathname.replace(/\/(edit|viewform)?$/, '/viewform') + '?embedded=true', tall: 640 };
    const at = path.indexOf('d');
    const kind = ['document', 'spreadsheets', 'presentation'].includes(path[0]) && path[0];
    if (path[at + 1] === 'e') return { site: 'Google Docs', src: url.href };
    const key = id(path[at + 1]);
    return kind && key ? { site: 'Google Docs', src: 'https://docs.google.com/' + kind + '/d/' + key + (kind === 'presentation' ? '/embed' : '/preview') } : null;
  }],
  [/(^|\.)google\.[a-z.]+$|^maps\.app\.goo\.gl$/, (url) => (url.pathname.startsWith('/maps/embed') ? { site: 'Google Maps', src: 'https://www.google.com' + url.pathname + url.search } : null)],
  [/(^|\.)openstreetmap\.org$/, (url) => {
    if (url.pathname.startsWith('/export/embed')) return { site: 'OpenStreetMap', src: url.href };
    const [zoom, lat, lon] = (/map=(\d+)\/(-?[\d.]+)\/(-?[\d.]+)/.exec(url.hash) ?? []).slice(1).map(Number);
    return Number.isFinite(lon) ? { site: 'OpenStreetMap', src: mapSrc(lat, lon, zoom) } : null;
  }],
  [/(^|\.)codepen\.io$/, (_, path) => (id(path[0]) && id(path[2]) ? { site: 'CodePen', src: 'https://codepen.io/' + path[0] + '/embed/' + path[2] + '?default-tab=result', tall: 400 } : null)],
  [/(^|\.)figma\.com$/, (url) => ({ site: 'Figma', src: 'https://www.figma.com/embed?embed_host=yourspace&url=' + encodeURIComponent(url.href) })],
  [/(^|\.)giphy\.com$/, (_, path) => {
    const key = id(path.at(-1)?.split('-').at(-1));
    return key ? { site: 'Giphy', src: 'https://giphy.com/embed/' + key } : null;
  }],
  [/(^|\.)archive\.org$/, (_, path) => (id(path[1], /^[\w.-]+$/) ? { site: 'Internet Archive', src: 'https://archive.org/embed/' + path[1] } : null)],
  [/^store\.steampowered\.com$/, (_, path) => (/^\d+$/.test(path[1] ?? '') ? { site: 'Steam', src: 'https://store.steampowered.com/widget/' + path[1] + '/', tall: 190 } : null)],
  [/^(www\.)?loom\.com$/, (_, path) => (id(path[1]) ? { site: 'Loom', src: 'https://www.loom.com/embed/' + path[1] } : null)],
];

/** An OpenStreetMap frame with a pin in the middle. */
export function mapSrc(lat: number, lon: number, zoom = 14): string {
  const span = 360 / 2 ** zoom;
  const box = [lon - span, lat - span / 2, lon + span, lat + span / 2].map((n) => n.toFixed(5)).join(',');
  return 'https://www.openstreetmap.org/export/embed.html?bbox=' + encodeURIComponent(box) + '&layer=mapnik&marker=' + encodeURIComponent(lat.toFixed(5) + ',' + lon.toFixed(5));
}

/** The address in something pasted: a link, or the `src` of an embed code. */
export function pastedUrl(text: string): string {
  const src = /<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i.exec(text)?.[1];
  const value = (src ?? text).trim().replaceAll('&amp;', '&');
  return value.startsWith('//') ? 'https:' + value : /^[a-z]+:/i.test(value) ? value : value ? 'https://' + value : '';
}

export function toEmbed(text: string): Embed | null {
  let url: URL;
  try {
    url = new URL(pastedUrl(text));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !url.hostname.includes('.')) return null;
  const path = url.pathname.split('/').filter(Boolean);
  for (const [host, make] of SITES) if (host.test(url.hostname)) {
    const made = make(url, path);
    if (made) return made;
  }
  return { site: url.hostname.replace(/^www\./, ''), src: url.href };
}

/** Whether something pasted names a Nostr post or article rather than a website. */
export function toNostrRef(text: string): string | null {
  const found = /(?:^|[/:\s])((?:note|nevent|naddr)1[02-9ac-hj-np-z]{20,})/i.exec(text.trim())?.[1];
  if (!found) return null;
  try {
    nip19.decode(found);
    return found;
  } catch {
    return null;
  }
}
