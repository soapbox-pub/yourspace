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
  plugins: [react()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'public/viewer',
    emptyOutDir: true,
    lib: { entry: 'src/viewer.tsx', formats: ['iife'], name: 'YourSpace', fileName: () => 'yourspace.js' },
  },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
});
