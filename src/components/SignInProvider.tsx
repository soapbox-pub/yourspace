import { useCallback, useState, type ReactNode } from 'react';

import AuthDialog from '@/components/auth/AuthDialog';
import { SignInContext } from '@/space/parts';

/** Lets any widget on a page open the sign-in dialog. */
export function SignInProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  return (
    <SignInContext value={show}>
      {children}
      <AuthDialog isOpen={open} onClose={() => setOpen(false)} />
    </SignInContext>
  );
}
