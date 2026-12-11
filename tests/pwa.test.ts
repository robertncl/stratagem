import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { listFiles, serviceWorker } from '../build/pwa';

// a stand-in for dist/
function site(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'stratagem-pwa-'));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  return dir;
}

/** The worker's list of files and its version. */
function read(sw: string) {
  return { files: JSON.parse(/const FILES = (\[.*\]);/.exec(sw)![1]) as string[], version: /const VERSION = "(\w+)";/.exec(sw)![1] };
}

describe('installable app', () => {
  it('keeps every file of the build, but itself and source maps', () => {
    const dir = site({ 'index.html': '<!doctype html>', 'assets/main-1.js': 'a', 'assets/main-1.js.map': '{}', 'icons/icon.svg': '<svg/>', 'sw.js': 'old' });
    try {
      expect(listFiles(dir)).toEqual(['assets/main-1.js', 'icons/icon.svg', 'index.html']);
      const sw = serviceWorker(dir, listFiles(dir));
      expect(read(sw).files).toEqual(['./', 'assets/main-1.js', 'icons/icon.svg', 'index.html']);
      // the template is filled in, and the result is valid JavaScript
      expect(sw).not.toMatch(/__\w+__/);
      expect(() => new Function(sw)).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('is a new version whenever any file changes', () => {
    const dir = site({ 'index.html': 'one', 'assets/a.js': 'a' });
    try {
      const v1 = read(serviceWorker(dir, listFiles(dir))).version;
      expect(read(serviceWorker(dir, listFiles(dir))).version).toBe(v1);
      writeFileSync(join(dir, 'index.html'), 'two');
      expect(read(serviceWorker(dir, listFiles(dir))).version).not.toBe(v1);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('has the manifest and icons the page names', () => {
    const page = readFileSync('index.html', 'utf8');
    expect(page).toContain('rel="manifest" href="manifest.webmanifest"');
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    expect(manifest.start_url).toBe('./');
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
    const icons = [...manifest.icons.map((i: { src: string }) => i.src), /apple-touch-icon" href="([^"]+)"/.exec(page)![1]];
    for (const src of icons) expect(existsSync(join('public', src)), src).toBe(true);
  });
});
