import { cn } from '@/lib/utils';

/** The ghost and the wordmark. `compact` drops the word on small screens. */
export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <img src="/icon.svg" alt="" className="size-9 shrink-0" />
      <span className={cn('font-display text-xl font-black italic tracking-tight', compact && 'max-sm:hidden')}>yourspace</span>
    </span>
  );
}
