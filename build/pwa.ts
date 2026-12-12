// A Vite plugin that makes the build an installable app that plays offline:
// once the site is written, it lists every file in it and writes the service
// worker (sw-template.js) to keep them all on the device.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const SW = 'sw.js';

/** Every file under a folder, as sorted URL paths relative to it, but the service worker itself and source maps. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.filter((f) => f !== SW && !f.endsWith('.map')).sort();
}

/** A short hash of the worker and the files' names and contents: any change to the build makes a new version. */
export function buildVersion(dir: string, files: string[], template: string): string {
  const h = createHash('sha256').update(template);
  for (const f of files) h.update('\0').update(f).update('\0').update(readFileSync(join(dir, f)));
  return h.digest('hex').slice(0, 12);
}

/** The service worker's source, to keep these files of the build in `dir`. */
export function serviceWorker(dir: string, files: string[]): string {
  const template = readFileSync(join(import.meta.dirname, 'sw-template.js'), 'utf8');
  const version = buildVersion(dir, files, template);
  // './' is the page itself, as a visitor opens it
  return template.replace('__VERSION__', JSON.stringify(version)).replace('__FILES__', JSON.stringify(['./', ...files]));
}

export function pwa(): Plugin {
  let outDir = 'dist';
  return {
    name: 'stratagem-pwa',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    // after the bundle and the public folder are written
    closeBundle() {
      writeFileSync(join(outDir, SW), serviceWorker(outDir, listFiles(outDir)));
    },
  };
}
