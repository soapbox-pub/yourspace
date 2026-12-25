import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import { hexToBase36 } from '@/lib/nsite/subdomain';

/**
 * Sealed frames for code this app didn't write.
 *
 * Each runs on a subdomain of iframe.diy that nothing else shares, so it can't
 * read this app's storage, where keys live, or another frame's. The frame asks
 * its parent for every file over `postMessage`, and only gets what's handed to
 * it here.
 */

const DOMAIN = 'iframe.diy';
const SEED = 'yourspace:seed';

export interface FrameFile {
  type: string;
  body: string;
}

/** A random value that never leaves this browser, which keeps frame addresses unguessable. */
function seed(): string {
  const stored = localStorage.getItem(SEED);
  if (stored) return stored;
  const made = crypto.randomUUID();
  localStorage.setItem(SEED, made);
  return made;
}

export function frameOrigin(purpose: string, id: string): string {
  const text = new TextEncoder();
  return 'https://' + hexToBase36(bytesToHex(hmac(sha256, text.encode(seed()), text.encode(purpose + '|' + id)))) + '.' + DOMAIN;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

interface Rpc {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: Record<string, unknown>;
}

/** Serves files to one frame, and passes messages both ways. Returns a way to send to it and a way to stop. */
export function serveFrame(frame: HTMLIFrameElement, origin: string, files: Map<string, FrameFile>, onMessage?: (message: Record<string, unknown>) => void) {
  let version = 1;
  const post = (message: Record<string, unknown>) => frame.contentWindow?.postMessage({ jsonrpc: '2.0', ...message }, origin);

  const answer = (id: unknown, url: unknown) => {
    let path: string;
    try {
      const parsed = new URL(String(url));
      if (parsed.origin !== origin) throw new Error();
      path = parsed.pathname;
    } catch {
      post({ id, error: { code: -32003, message: 'Invalid URL' } });
      return;
    }
    const file = files.get(path === '/index.html' ? '/' : path);
    const bytes = new TextEncoder().encode(file?.body ?? 'Not found');
    post({
      id,
      result: {
        status: file ? 200 : 404, statusText: file ? 'OK' : 'Not Found',
        headers: { 'Content-Type': file?.type ?? 'text/plain', 'Cache-Control': 'no-cache' },
        // The first version of the protocol only carries text.
        body: version >= 2 ? bytes : toBase64(bytes),
      },
    });
  };

  const listen = (event: MessageEvent) => {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    const { jsonrpc, id, method, params } = (event.data ?? {}) as Rpc;
    if (jsonrpc !== '2.0') return;
    if (method === 'ready' && id === undefined) {
      version = typeof params?.version === 'number' ? params.version : 1;
      post({ method: 'init', params: { version: 2 } });
    } else if (method === 'fetch' && id !== undefined) {
      answer(id, (params?.request as { url?: unknown } | undefined)?.url);
    } else if (method === 'napplet' && id !== undefined) {
      post({ id, result: null });
      if (params) onMessage?.(params);
    }
  };
  window.addEventListener('message', listen);
  return {
    send: (message: Record<string, unknown>) => post({ method: 'napplet', params: message }),
    stop: () => window.removeEventListener('message', listen),
  };
}
