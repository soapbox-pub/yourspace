import { useCallback, useMemo } from 'react';
import { useSeoMeta } from '@unhead/react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { TopBar } from '@/components/TopBar';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useNip05 } from '@/hooks/useNip05';
import { tryParseUserParam } from '@/lib/userParam';
import { usePerson } from '@/space/nostr';
import { blossomUrls, usePublishedSpace } from '@/space/site';
import { SpaceView } from '@/space/Space';
import { settle, starterDoc } from '@/space/templates';
import { measureText } from '@/space/textStyle';

import { Haunting } from './Edit';
import NotFound from './NotFound';

/**
 * Somebody's space, at `/npub1…`, `/name@site.com`, or `/site.com`. People who
 * haven't made one get the classic layout filled in from their Nostr profile,
 * so every friend in a Top 8 leads somewhere.
 */
export function UserPage() {
  const { user: param = '', page: slug = '' } = useParams();
  const parsed = useMemo(() => tryParseUserParam(param), [param]);
  const nip05 = useNip05(parsed?.kind === 'nip05' ? parsed.identifier : undefined);
  const pubkey = parsed?.kind === 'ref' ? parsed.ref.pubkey : nip05.data ?? undefined;
  const { user } = useCurrentUser();
  const person = usePerson(pubkey);
  const site = usePublishedSpace(pubkey);
  const navigate = useNavigate();
  const go = useCallback((next: string) => navigate('/' + param + (next ? '/' + next : '')), [navigate, param]);

  const blank = useMemo(() => {
    const doc = starterDoc();
    return settle(doc, (el, width, scale) => measureText(el, doc.theme, width, scale));
  }, []);
  const doc = site.data?.doc ?? blank;
  const servers = site.data?.servers;
  const assetUrls = useMemo(() => blossomUrls(servers ?? []), [servers]);

  useSeoMeta({
    title: pubkey ? (site.data?.doc.title || person.name + '’s space') + ' · YourSpace' : 'YourSpace',
    description: site.data?.doc.description || (pubkey ? person.name + '’s page on YourSpace' : undefined),
  });

  if (!parsed || (parsed.kind === 'nip05' && !nip05.isPending && !pubkey)) return <NotFound />;
  if (!pubkey || site.isPending) return <Haunting label="Knocking on the door…" />;

  const mine = user?.pubkey === pubkey;
  return (
    <>
      <TopBar person={person} mine={mine} layout={!mine && site.data && site.data.doc.copy !== false ? pubkey : undefined} />
      {site.error && <p className="relative z-10 bg-ys-yellow px-4 py-3 text-center font-semibold text-ys-navy">{site.error.message}</p>}
      {site.data === null && (
        <p className="relative z-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-ys-lime px-4 py-3 text-center font-semibold text-ys-navy">
          {mine ? 'You haven’t made your page yet, so visitors see a plain one.' : person.name + ' hasn’t decorated yet. Everything below comes from their Nostr profile.'}
          <Link to="/edit" className="underline underline-offset-4">{mine ? 'Make your page' : 'Make one of your own'}</Link>
        </p>
      )}
      <SpaceView doc={doc} owner={pubkey} slug={slug} go={go} assetUrls={assetUrls} minHeight="calc(100dvh - var(--ys-bar))" />
    </>
  );
}
