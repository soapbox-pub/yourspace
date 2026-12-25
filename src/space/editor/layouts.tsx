import { useEffect, useMemo, useRef, useState } from 'react';
import type { NostrEvent } from '@nostrify/nostrify';
import { Eraser, History } from 'lucide-react';

import { borrowLayout, useSharedLayouts, useSpaceIn, type FoundSpace } from '../community';
import type { SpaceDoc } from '../doc';
import { usePerson } from '../nostr';
import { Thumb } from '../Space';
import { templateDoc, TEMPLATES, type Template } from '../templates';
import { Toggle } from './fields';
import { usePage, useEditor, type Editor } from './store';

/** Layouts to start from, or start over with. */

export function LayoutCard({ template, pick, height }: { template: Template; pick: () => void; height: number }) {
  const doc = useMemo(() => templateDoc(template), [template]);
  return (
    <div className="ed-layout">
      <Thumb doc={doc} height={height} className="ed-layout-pic" />
      <b>{template.name}</b><small>{template.line}</small>
      <button type="button" className="ed-cover" aria-label={'Use the ' + template.name + ' layout'} onClick={pick} />
    </div>
  );
}

function SharedCard({ event, pick, height }: { event: NostrEvent; pick: (found: FoundSpace) => void; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const found = useSpaceIn(near ? event : undefined);
  const person = usePerson(event.pubkey);
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNear(true), { rootMargin: '200px' });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  const space = found.data;
  // Pages whose authors keep their layout to themselves, and ones that didn't load.
  if (near && !found.isPending && (!space || space.doc.copy === false || !space.doc.pages[0].els.length)) return null;
  return (
    <div ref={ref} className="ed-layout">
      {space ? <Thumb doc={space.doc} height={height} className="ed-layout-pic" /> : <div style={{ height, background: '#e2d2fb' }} />}
      <b>{person.name}’s page</b><small>{space?.doc.theme.name ?? 'Loading…'}</small>
      {space && <button type="button" className="ed-cover" aria-label={'Use the layout of ' + person.name + '’s page'} onClick={() => pick(space)} />}
    </div>
  );
}

export type PickLayout = (doc: SpaceDoc | null) => void;

/** Every layout, for choosing the first one. `null` is a blank page. */
export function LayoutGallery({ pick, phone }: { pick: PickLayout; phone: boolean }) {
  const height = phone ? 190 : 240;
  const shared = useSharedLayouts(24);
  return (
    <>
      <div className="ed-layouts">
        <button type="button" className="ed-layout ed-blank" onClick={() => pick(null)}><span>+</span><b>Blank page</b><small>Start from nothing</small></button>
        {TEMPLATES.map((template) => <LayoutCard key={template.id} template={template} pick={() => pick(templateDoc(template))} height={height} />)}
      </div>
      {shared.events.length > 0 && (
        <>
          <h2 className="ed-shared-title">Layouts from real pages</h2>
          <div className="ed-layouts">{shared.events.map((event) => <SharedCard key={event.id} event={event} height={height} pick={(found) => void borrowLayout(found).then(pick)} />)}</div>
        </>
      )}
    </>
  );
}

/** The Layouts panel in the editor. */
export function LayoutPanel({ editor, published, say }: { editor: Editor; published?: SpaceDoc; say: (text: string) => void }) {
  const page = usePage(editor);
  const doc = useEditor(editor, (state) => state.doc);
  const dirty = useEditor(editor, (state) => state.dirty);
  const [withTheme, setWithTheme] = useState(true);
  const [busy, setBusy] = useState(false);
  const shared = useSharedLayouts(24);
  const many = doc.pages.length > 1;

  const use = (next: SpaceDoc) => {
    editor.applyLayout(next, withTheme);
    say(many ? 'New layout for ' + page.title + '.' : 'New layout is on.');
  };
  const clear = () => {
    editor.clearPage();
    say(page.title + ' is empty.');
  };

  return (
    <>
      <h3 className="ed-first">Start over</h3>
      <button type="button" className="ed-btn ed-wide" disabled={!page.els.length} onClick={clear}><Eraser size={17} aria-hidden="true" />Clear {many ? page.title : 'the page'}</button>
      {published && dirty && (
        <button type="button" className="ed-btn ed-wide" onClick={() => { editor.replace(published, false); say('Back to your published page.'); }}><History size={17} aria-hidden="true" />Go back to my published page</button>
      )}
      <h3>Swap in a layout</h3>
      <p className="ed-hint">A layout replaces everything on {many ? 'this page' : 'your page'}. Undo brings the old version back.</p>
      <Toggle label="Use the layout’s theme, too" on={withTheme} set={setWithTheme} />
      <div className="ed-layouts ed-narrow">{TEMPLATES.map((template) => <LayoutCard key={template.id} template={template} height={118} pick={() => use(templateDoc(template))} />)}</div>
      <h3>From real pages</h3>
      {busy && <p className="ed-hint" role="status">Copying the layout…</p>}
      {!shared.isPending && !shared.events.length && <p className="ed-hint">Nobody has published a page yet. Layouts show up here as people do.</p>}
      <div className="ed-layouts ed-narrow">
        {shared.events.map((event) => (
          <SharedCard key={event.id} event={event} height={118} pick={(found) => { setBusy(true); void borrowLayout(found).then(use).finally(() => setBusy(false)); }} />
        ))}
      </div>
    </>
  );
}
