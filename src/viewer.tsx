import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NostrLoginProvider } from '@nostrify/react/login';
import { nip19 } from 'nostr-tools';

import './lib/polyfills.ts';

import { AppProvider } from '@/components/AppProvider';
import NostrProvider from '@/components/NostrProvider';
import { useLoginActions } from '@/hooks/useLoginActions';
import { DEFAULT_CONFIG } from '@/lib/defaultConfig';

import { HOME } from './space/context';
import { parseDoc, type SpaceDoc } from './space/doc';
import { SignInContext } from './space/parts';
import { SpaceView } from './space/Space';
import css from './space/space.css?inline';
import { DEFAULT_THEME } from './space/themes';

/**
 * The script inside every published page.
 *
 * It draws the document sitting next to it at `/yourspace.json`, so the page
 * works on any nsite gateway. Visitors sign in with a browser extension here;
 * anybody without one is sent to the same page on YourSpace, since a stranger's
 * site is no place to ask for a key.
 */

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 60_000 } } });
const assetUrls = (path: string) => [path];
const slugOf = (path: string) => path.replace(/index\.html$/, '').replace(/^\/+|\/+$/g, '');

function Site({ doc, owner }: { doc: SpaceDoc; owner: string }) {
  const [slug, setSlug] = useState(() => slugOf(location.pathname));
  const login = useLoginActions();

  useEffect(() => {
    const back = () => setSlug(slugOf(location.pathname));
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  const go = useCallback((next: string) => {
    history.pushState(null, '', next ? '/' + next + '/' : '/');
    setSlug(next);
    scrollTo(0, 0);
  }, []);
  const signIn = () => {
    const elsewhere = () => location.assign(HOME + '/' + nip19.npubEncode(owner));
    if ('nostr' in window) login.extension().catch(elsewhere);
    else elsewhere();
  };

  return (
    <SignInContext value={signIn}>
      <SpaceView doc={doc} owner={owner} slug={slug} go={go} standalone assetUrls={assetUrls} />
    </SignInContext>
  );
}

async function start() {
  const root = document.getElementById('yourspace');
  const owner = root?.dataset.owner ?? '';
  if (!root || !/^[0-9a-f]{64}$/.test(owner)) return;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  try {
    const response = await fetch('/yourspace.json');
    const doc = parseDoc(await response.json(), DEFAULT_THEME);
    createRoot(root).render(
      <AppProvider storageKey="yourspace:config" defaultConfig={DEFAULT_CONFIG}>
        <QueryClientProvider client={queryClient}>
          <NostrLoginProvider storageKey="yourspace:login">
            <NostrProvider><Site doc={doc} owner={owner} /></NostrProvider>
          </NostrLoginProvider>
        </QueryClientProvider>
      </AppProvider>,
    );
  } catch (error) {
    console.error(error);
    root.textContent = 'This page didn’t load. Refresh to try again.';
  }
}

void start();
