import { useState } from 'react';
import { ImagePlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useUploadFile } from '@/hooks/useUploadFile';
import { shrinkPicture } from '@/space/assets';
import { usePerson, useSaveProfile } from '@/space/nostr';
import { Avatar } from '@/space/parts';

/** Changes the name, picture, and bio that every widget (and every other Nostr app) shows. */
export function ProfileDialog({ onClose }: { onClose: () => void }) {
  const { user } = useCurrentUser();
  const person = usePerson(user?.pubkey);
  const save = useSaveProfile();
  const upload = useUploadFile();
  const [edits, setEdits] = useState<{ name?: string; about?: string; picture?: string }>({});
  const [problem, setProblem] = useState('');
  const known = person.name.startsWith('npub1') ? '' : person.name;
  const shown = { ...person, name: edits.name || known || '?', picture: edits.picture ?? person.picture };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem('');
    try {
      const { blob } = await shrinkPicture(file);
      const tags = await upload.mutateAsync(new File([blob], 'picture', { type: blob.type }));
      const picture = tags.find(([name]) => name === 'url')?.[1];
      if (picture) setEdits((now) => ({ ...now, picture }));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That picture didn’t upload. Try again.');
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-[95vw] overflow-y-auto rounded-2xl sm:max-w-md">
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); save.mutate(edits, { onSuccess: onClose }); }}>
          <DialogTitle>Edit your profile</DialogTitle>
          <DialogDescription>Shown on your page and in other Nostr apps you use.</DialogDescription>
          <div className="flex items-center gap-4">
            <Avatar person={shown} className="!size-20 shrink-0 !rounded-lg text-3xl" />
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 font-medium focus-within:ring-2 focus-within:ring-ring hover:bg-accent">
              <ImagePlus className="size-4" aria-hidden="true" />{upload.isPending ? 'Uploading…' : 'Change picture'}
              <input type="file" accept="image/*" className="sr-only" disabled={upload.isPending} onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ''; }} />
            </label>
          </div>
          <label className="grid gap-1.5 text-sm font-medium">Name<Input value={edits.name ?? known} maxLength={80} onChange={(event) => setEdits({ ...edits, name: event.target.value })} /></label>
          <label className="grid gap-1.5 text-sm font-medium">Bio<Textarea rows={6} value={edits.about ?? person.about ?? ''} maxLength={3000} onChange={(event) => setEdits({ ...edits, about: event.target.value })} /></label>
          {(problem || save.error) && <p className="text-sm text-destructive" role="alert">{problem || save.error?.message}</p>}
          <Button type="submit" disabled={save.isPending || upload.isPending} className="h-12 rounded-full">{save.isPending ? 'Saving…' : 'Save profile'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
