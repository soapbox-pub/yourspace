import { sha256Hex } from '@/lib/nsite/blobs';

/**
 * Pictures and songs added to a page.
 *
 * A document refers to one as `asset:<sha256>.<ext>`. Until the page is
 * published the bytes live in this browser, so nobody needs an account to
 * start building. Publishing uploads them to Blossom under that same hash and
 * lists them in the site as `/assets/<sha256>.<ext>`, so a published page
 * carries its own pictures.
 */

const DB = 'yourspace';
const STORE = 'assets';
const REF = /^asset:([0-9a-f]{64})\.([a-z0-9]{2,5})$/;

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/ogg': 'ogg',
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'video/mp4': 'mp4', 'video/webm': 'webm',
};
const TYPES: Record<string, string> = Object.fromEntries(Object.entries(EXTENSIONS).map(([type, ext]) => [ext, type]));

export interface AssetRef {
  sha256: string;
  ext: string;
  path: string;
  type: string;
}

export function parseAsset(ref: unknown): AssetRef | null {
  const match = typeof ref === 'string' ? REF.exec(ref) : null;
  if (!match) return null;
  const [, sha256, ext] = match;
  return { sha256, ext, path: '/assets/' + sha256 + '.' + ext, type: TYPES[ext] ?? 'application/octet-stream' };
}

let opening: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = work(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAsset(sha256: string): Promise<Blob | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  try {
    return (await run('readonly', (store) => store.get(sha256))) as Blob | undefined;
  } catch {
    return undefined;
  }
}

/** Keeps bytes that are already known to match their hash. */
export const putAsset = (sha256: string, blob: Blob) => run('readwrite', (store) => store.put(blob, sha256));

const urls = new Map<string, Promise<string | undefined>>();

/** An object URL for an asset this browser holds. */
export function localAssetUrl(sha256: string): Promise<string | undefined> {
  let url = urls.get(sha256);
  if (!url) {
    url = getAsset(sha256).then((blob) => {
      if (blob) return URL.createObjectURL(blob);
      urls.delete(sha256);
      return undefined;
    });
    urls.set(sha256, url);
  }
  return url;
}

const MAX_SIDE = 1600;
const MAX_BYTES = 20 * 1024 * 1024;

/** Phone photos are far bigger than any page shows them. GIFs are left alone so they keep moving. */
export async function shrinkPicture(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This browser can’t read that picture. Try a JPG, PNG, WebP, or GIF.');
  });
  const { width, height } = bitmap;
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  // JPEGs are always redrawn, which drops the location phones write into them.
  if (file.type === 'image/gif' || (k === 1 && file.size < 400_000 && file.type !== 'image/jpeg' && EXTENSIONS[file.type])) return { blob: file, width, height };

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
  if (!blob) throw new Error('That picture couldn’t be resized.');
  return { blob, width: canvas.width, height: canvas.height };
}

export interface AddedAsset {
  ref: string;
  width: number;
  height: number;
}

export async function addAsset(file: File): Promise<AddedAsset> {
  let blob: Blob = file;
  let size = { width: 0, height: 0 };
  if (file.type.startsWith('image/')) {
    const { blob: small, ...rest } = await shrinkPicture(file);
    blob = small;
    size = rest;
  }
  const ext = EXTENSIONS[blob.type];
  if (!ext) throw new Error('That kind of file can’t go on a page. Pictures, GIFs, MP3s, and MP4s work.');
  if (blob.size > MAX_BYTES) throw new Error('That file is over 20 MB, which is too big for a page.');

  const sha256 = await sha256Hex(await blob.arrayBuffer());
  await run('readwrite', (store) => store.put(blob, sha256));
  return { ref: 'asset:' + sha256 + '.' + ext, ...size };
}

/** Every asset a document mentions, wherever in it. */
export function assetsIn(value: unknown, found = new Map<string, AssetRef>()): Map<string, AssetRef> {
  if (typeof value === 'string') {
    const ref = parseAsset(value);
    if (ref) found.set(ref.path, ref);
  } else if (Array.isArray(value)) {
    value.forEach((item) => assetsIn(item, found));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => assetsIn(item, found));
  }
  return found;
}
