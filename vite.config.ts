import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { csp } from './build/csp';
import { pwa } from './build/pwa';

export default defineConfig({
  base: './',
  // csp: built pages run and load only what the site serves
  // pwa: an installable app that plays offline (the manifest and icons are in public/, the service worker is written at build)
  plugins: [csp(), pwa()],
  build: {
    target: 'es2022',
    // the lazily loaded 3D model chunk (three.js) is about 580 kB
    chunkSizeWarningLimit: 700,
    // two pages: the game and its guide
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), guide: resolve(import.meta.dirname, 'guide.html') } },
  },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
