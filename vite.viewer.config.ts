import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Builds the viewer that ships inside published pages into `public/viewer`,
 * where the app picks it up at publish time.
 *
 * One classic script with its styles inside: a Blossom server may hand a file
 * back with any Content-Type, and browsers refuse stylesheets and modules that
 * arrive as something else.
 */
export default defineConfig({
  plugins: [
    react(),
    {
      // The runtime mini apps load, served to their frames as text.
      name: 'napplet-prelude',
      closeBundle() {
        const to = 'public/viewer/napplet-prelude.js';
        copyFileSync('node_modules/@napplet/shim/dist/prelude.global.js', to);
        writeFileSync(to, readFileSync(to, 'utf8').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));
      },
    },
  ],
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'public/viewer',
    emptyOutDir: true,
    lib: { entry: 'src/viewer.tsx', formats: ['iife'], name: 'YourSpace', fileName: () => 'yourspace.js' },
  },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
});
