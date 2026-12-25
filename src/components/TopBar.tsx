import { Link } from 'react-router-dom';
import { PenLine } from 'lucide-react';

import { LoginArea } from '@/components/auth/LoginArea';
import { Logo } from '@/components/Logo';
import type { Person } from '@/space/demo';

/**
 * The strip across the top of every page but the editor.
 *
 * `layout` is the pubkey of a page whose author lets others start from it.
 *
 * What's under it is somebody else's design, which can claim to be anybody. The
 * name here comes from the address, so it's the one part that can't be faked.
 */
export function TopBar({ person, mine, layout }: { person?: Person; mine?: boolean; layout?: string }) {
  return (
    <header className="sticky top-0 z-50 h-[var(--ys-bar)] bg-ys-navy text-white">
      <div className="flex h-full items-center gap-3 pt-safe px-safe-or-3 sm:px-safe-or-4">
        <Link to="/" className="shrink-0 rounded-md" aria-label="YourSpace home">
          <Logo compact={!!person} />
        </Link>
        <span className="min-w-0 flex-1 truncate font-semibold text-ys-lavender">{person?.name}</span>
        {layout && <Link to={'/edit?from=' + layout} className="flex h-9 shrink-0 items-center rounded-lg border-2 border-ys-lavender/50 px-3 text-sm font-bold hover:bg-white/15">Use this layout</Link>}
        <Link to="/edit" className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-ys-lime px-3 text-sm font-bold text-ys-navy hover:brightness-110">
          <PenLine className="size-4" aria-hidden="true" />
          <span className={layout ? 'max-sm:hidden' : undefined}>{mine ? 'Edit page' : 'Editor'}</span>
        </Link>
        <LoginArea compact className="shrink-0" />
      </div>
    </header>
  );
}
