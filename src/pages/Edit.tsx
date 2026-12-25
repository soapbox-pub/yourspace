import { useEffect, useState } from 'react';
import { useSeoMeta } from '@unhead/react';
import { Link, useSearchParams } from 'react-router-dom';

import { Logo } from '@/components/Logo';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { SpaceDoc } from '@/space/doc';
import { EditorShell } from '@/space/editor/EditorShell';
import { LayoutGallery } from '@/space/editor/layouts';
import { Editor, readDraft } from '@/space/editor/store';
import { usePublishedSpace } from '@/space/site';
import { blankDoc, templateDoc, TEMPLATES } from '@/space/templates';
import { borrowLayout } from '@/space/community';

/**
 * Opens the right page to edit: the layout named in the link, else the draft in
 * this browser, else what's published, else a choice of layouts.
 */
export default function Edit() {
  useSeoMeta({ title: 'Edit your page · YourSpace' });
  const [params, setParams] = useSearchParams();
  const { user } = useCurrentUser();
  const compact = useMediaQuery('(max-width: 819px)');
  const published = usePublishedSpace(user?.pubkey);
  const [editor, setEditor] = useState<Editor | null>(() => {
    const template = TEMPLATES.find(({ id }) => id === params.get('layout'));
    const draft = readDraft();
    const device = matchMedia('(max-width: 819px)').matches ? 'm' : 'd';
    if (template) {
      // The old draft goes underneath, so undo brings it back.
      const next = new Editor(draft?.doc ?? templateDoc(template), device, true);
      if (draft) next.replace({ ...templateDoc(template), title: draft.doc.title, description: draft.doc.description, updated: draft.doc.updated });
      return next;
    }
    if (params.has('from')) return null;
    return draft?.dirty ? new Editor(draft.doc, device, true) : null;
  });

  useEffect(() => {
    if (params.has('layout')) setParams({}, { replace: true });
  }, [params, setParams]);
  useEffect(() => () => editor?.dispose(), [editor]);

  // "Use this layout" on somebody's page.
  const from = params.get('from') ?? undefined;
  const lender = usePublishedSpace(from && /^[0-9a-f]{64}$/.test(from) ? from : undefined);
  const lent = lender.data;
  useEffect(() => {
    if (!lent || lent.doc.copy === false) return;
    let live = true;
    void borrowLayout(lent).then((doc) => {
      if (!live) return;
      const draft = readDraft();
      const next = new Editor(draft?.doc ?? doc, matchMedia('(max-width: 819px)').matches ? 'm' : 'd', true);
      if (draft) next.replace({ ...doc, title: draft.doc.title, description: draft.doc.description, updated: draft.doc.updated });
      setEditor(next);
      setParams({}, { replace: true });
    });
    return () => { live = false; };
  }, [lent, setParams]);

  const start = (doc: SpaceDoc, dirty: boolean) => setEditor(new Editor(doc, compact ? 'm' : 'd', dirty));

  if (editor) return <EditorShell editor={editor} compact={compact} />;

  if (from && (lender.isPending || (lent && lent.doc.copy !== false))) return <Haunting label="Copying the layout…" />;
  if (user && published.isPending) return <Haunting label="Looking for your page…" />;
  if (published.data) return <Resume doc={published.data.doc} start={start} />;

  // Nothing unpublished here and nothing found on the network. A clean draft still beats starting over.
  const draft = readDraft();
  if (draft) return <Resume doc={draft.doc} start={start} />;

  return (
    <div className="min-h-dvh bg-ys-pastel text-ys-navy">
      <header className="ys-sky flex items-center justify-between px-safe-or-5 pb-4 pt-safe-or-4 text-white">
        <Link to="/" aria-label="YourSpace home"><Logo /></Link>
      </header>
      <div className="mx-auto max-w-7xl px-5 pb-5 pt-8">
        <h1 className="font-display text-4xl font-black italic sm:text-5xl">Pick a layout</h1>
        <p className="mt-2 max-w-xl text-lg text-ys-dusk">Move, restyle, or delete any part of a layout once you’re in the editor.</p>
        {published.error && <p className="mt-2 font-semibold text-red-700">{published.error.message}</p>}
      </div>
      <LayoutGallery phone={compact} pick={(doc) => start(doc ?? blankDoc(compact), true)} />
    </div>
  );
}

/** Opens a document straight away. */
function Resume({ doc, start }: { doc: SpaceDoc; start: (doc: SpaceDoc, dirty: boolean) => void }) {
  useEffect(() => start(doc, false), [doc, start]);
  return <Haunting label="Opening your page…" />;
}

export function Haunting({ label }: { label: string }) {
  return (
    <div className="ys-sky grid min-h-dvh place-items-center text-white">
      <p className="text-center font-display text-xl font-bold italic" role="status">
        <img src="/icon.svg" alt="" className="y-fx-float mx-auto mb-4 w-28" />{label}
      </p>
    </div>
  );
}
