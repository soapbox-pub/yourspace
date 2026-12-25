import { NSet, type NostrEvent, type NostrFilter } from '@nostrify/nostrify';
import type { useNostr } from '@nostrify/react';

export type Pool = ReturnType<typeof useNostr>['nostr'];

interface Patience {
  signal?: AbortSignal;
  /** Longest to wait in all. */
  limit: number;
  /** How long slower relays get once the first one has finished. */
  after: number;
}

/**
 * Asks several relays the same thing and merges the answers.
 *
 * The pool's own `query` gives slower relays a fifth of a second after the
 * first one finishes, which often leaves out the only relay holding somebody's
 * profile. This lets each question say how long the rest are worth waiting for.
 */
export async function ask(nostr: Pool, relays: string[], filters: NostrFilter[], { signal, limit, after }: Patience): Promise<NostrEvent[]> {
  const found = new NSet();
  const timeout = AbortSignal.timeout(limit);
  try {
    const messages = nostr.group(relays).req(filters, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, eoseTimeout: after });
    for await (const message of messages) {
      if (message[0] === 'EVENT') found.add(message[2]);
      else break;
    }
  } catch {
    // Out of time: what has arrived is the answer.
  }
  signal?.throwIfAborted();
  return [...found];
}
