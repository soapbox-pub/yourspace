import { useState } from 'react';
import { useNostr } from '@nostrify/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { nip19 } from 'nostr-tools';
import { Link } from 'react-router-dom';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAppContext } from '@/hooks/useAppContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { getEffectiveBlossomServers } from '@/lib/appBlossom';
import type { PublishProgress } from '@/lib/nsite/publish';

import { HOME } from '../context';
import { usePerson } from '../nostr';
import { useSignIn } from '../parts';
import { publishSpace, siteUrl, usePublishedSpace } from '../site';
import { widget } from '../widgets';
import { Toggle } from './fields';
import { useEditor, type Editor } from './store';

export function PublishDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { nostr } = useNostr();
  const { user } = useCurrentUser();
  const { config } = useAppContext();
  const signIn = useSignIn();
  const client = useQueryClient();
  const person = usePerson(user?.pubkey);
  const doc = useEditor(editor, (state) => state.doc);
  const current = usePublishedSpace(user?.pubkey);
  const [title, setTitle] = useState<string | null>(null);
  const [about, setAbout] = useState(doc.description);
  const [copy, setCopy] = useState(doc.copy !== false);
  const [progress, setProgress] = useState<PublishProgress | null>(null);
  const [copied, setCopied] = useState(false);
  const name = title ?? (doc.title || (user ? person.name + '’s space' : ''));

  const publish = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in first.');
      const servers = getEffectiveBlossomServers(config.blossomServerMetadata, config.useAppBlossomServers);
      const result = await publishSpace(
        { ...editor.state.doc, title: name.trim() || 'My space', description: about.trim(), copy: copy ? undefined : false },
        {
          nostr, signer: user.signer, pubkey: user.pubkey, name: person.name, servers, onProgress: setProgress,
          relays: config.relayMetadata.relays.filter((relay) => relay.write).map((relay) => relay.url),
          sources: [...new Set([...(current.data?.servers ?? []), ...servers])],
        },
      );
      editor.markPublished(result.doc);
      return result;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['space', user?.pubkey, 'site'] });
      void client.invalidateQueries({ queryKey: ['space', 'neighbors'] });
    },
    onSettled: () => setProgress(null),
  });

  const newPolls = doc.pages.some((page) => page.els.some((el) => el.type === 'poll' && !el.p.ev));
  const empty = [...new Set(doc.pages.flatMap((page) => page.els)
    .filter((el) => (['music', 'video', 'image', 'embed'].includes(el.type) && !el.p.src) || (el.type === 'slides' && !(Array.isArray(el.p.pics) && el.p.pics.length)) || (el.type === 'countdown' && !el.p.date))
    .map((el) => widget(el.type)?.label.toLowerCase()))];

  const path = user ? '/' + nip19.npubEncode(user.pubkey) : '';
  // Another device published after this draft was last in step with the network.
  const newer = !!current.data && current.data.doc.updated > doc.updated && !publish.data;

  return (
    <Dialog open onOpenChange={(open) => !open && !publish.isPending && onClose()}>
      <DialogContent className="ed-dialog max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
        {!user ? (
          <>
            <DialogTitle>Sign in to publish</DialogTitle>
            <DialogDescription>Your page is saved in this browser. Publishing signs it with your Nostr key, so it belongs to you. New here? You can make a key in the next step.</DialogDescription>
            <button type="button" className="ys-gel" onClick={() => { onClose(); signIn(); }}>join</button>
          </>
        ) : publish.data ? (
          <>
            <DialogTitle>Your page is live</DialogTitle>
            <DialogDescription>{publish.data.accepted} {publish.data.accepted === 1 ? 'relay has' : 'relays have'} it. Publish again any time to update it.</DialogDescription>
            {publish.data.missing.length > 0 && <p className="ed-error">{publish.data.missing.length === 1 ? 'One file' : publish.data.missing.length + ' files'} couldn’t be stored, so {publish.data.missing.length === 1 ? 'it' : 'they'} won’t show. Publish again to retry.</p>}
            <div className="ed-share">
              <span>{(HOME + path).replace('https://', '').slice(0, 34)}…</span>
              <button type="button" className="ed-btn" onClick={() => void navigator.clipboard.writeText(HOME + path).then(() => setCopied(true))}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? 'Copied' : 'Copy link'}</button>
            </div>
            <Link to={path} className="ys-gel">see your page</Link>
            <a className="ed-link" href={siteUrl(user.pubkey)} target="_blank" rel="noopener noreferrer">Open the copy outside YourSpace <ExternalLink size={14} aria-hidden="true" /></a>
          </>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); publish.mutate(); }}>
            <DialogTitle>Publish as {person.name}</DialogTitle>
            <DialogDescription>Anyone will be able to see this page and sign your wall.</DialogDescription>
            <label>Site name<input className="ed-input" value={name} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label>
            <label>Description<textarea className="ed-input" rows={2} value={about} maxLength={300} placeholder="Shown when somebody shares your link" onChange={(event) => setAbout(event.target.value)} /></label>
            <Toggle label="Let others start from my layout" on={copy} set={setCopy} />
            {newPolls && <p>Your poll goes out as a Nostr post, so people can vote from other apps, too.</p>}
            {newer && <p className="ed-error">You published a newer version from another device. Publishing this one replaces it.</p>}
            {empty.length > 0 && <p>Still empty: {empty.join(', ')}. Fill {empty.length === 1 ? 'that' : 'those'} in or delete {empty.length === 1 ? 'it' : 'them'} if you don’t want visitors to see a blank box.</p>}
            {publish.error && <p className="ed-error" role="alert">{publish.error.message}</p>}
            <button type="submit" className="ys-gel" disabled={publish.isPending}>
              {publish.isPending ? (progress ? 'uploading ' + progress.loaded + ' of ' + progress.total : 'publishing…') : 'publish'}
            </button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
