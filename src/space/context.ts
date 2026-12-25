import { createContext, useContext } from 'react';

import type { Device, Page, SpaceDoc, Theme } from './doc';

export interface SpaceContextValue {
  /** Whose page this is. Undefined while a logged-out visitor tries the editor, which fills widgets with sample data. */
  owner?: string;
  /** `thumb` is a still, non-interactive picture of a page with sample data. */
  mode: 'edit' | 'view' | 'thumb';
  device: Device;
  doc: SpaceDoc;
  theme: Theme;
  page: Page;
  /** True on a published copy running on its own address, outside YourSpace. */
  standalone: boolean;
  /** Addresses to try for a file the page carries. */
  assetUrls: (path: string, sha256: string) => string[];
  /** Opens another page of this site. */
  go: (slug: string) => void;
  /** Shows another page of this site in a window over this one. */
  popup?: (slug: string) => void;
  /** How many pages this one is shown inside, so a page can't contain itself forever. */
  depth?: number;
}

export const SpaceContext = createContext<SpaceContextValue | null>(null);

export function useSpace(): SpaceContextValue {
  const value = useContext(SpaceContext);
  if (!value) throw new Error('useSpace needs a SpaceContext around it');
  return value;
}

export const HOME = 'https://yourspace.live';

/** Name of the nsite a page is published as, under its author's key. */
export const SITE_ID = 'my-yourspace';
export const DOC_PATH = '/yourspace.json';
