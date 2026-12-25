import type { AppConfig } from '@/contexts/AppContext';
import { APP_BLOSSOM_SERVERS } from '@/lib/appBlossom';
import { APP_RELAYS } from '@/lib/appRelays';

export const DEFAULT_CONFIG: AppConfig = {
  theme: 'light',
  relayMetadata: APP_RELAYS,
  blossomServerMetadata: APP_BLOSSOM_SERVERS,
  useAppBlossomServers: true,
};
