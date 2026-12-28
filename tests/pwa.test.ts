import { afterEach, describe, expect, it, vi } from 'vitest';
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

  // runs the worker against a stand-in for the browser's caches
  it('answers from its own cache only, and installs past the HTTP cache', async () => {
    const dir = site({ 'index.html': 'page', 'assets/a.js': 'a' });
    const on: Record<string, (e: any) => void> = {};
    const added: { url: string; cache: string }[] = [];
    const opened: string[] = [];
    const cache = { addAll: async (reqs: typeof added) => void added.push(...reqs), match: async (req: any) => (req.url?.endsWith('a.js') ? 'mine' : undefined) };
    const caches = {
      open: async (name: string) => (opened.push(name), cache),
      match: () => {
        throw new Error('searched every cache of the origin');
      },
    };
    class Request {
      cache: string;
      constructor(public url: string, init: { cache: string }) {
        this.cache = init.cache;
      }
    }
    try {
      const sw = serviceWorker(dir, listFiles(dir));
      const self = { addEventListener: (type: string, fn: (e: any) => void) => (on[type] = fn) };
      new Function('self', 'caches', 'Request', 'location', 'fetch', sw)(self, caches, Request, { origin: 'https://x.test' }, async () => 'network');
      let done: Promise<unknown> = Promise.resolve();
      on.install({ waitUntil: (p: Promise<unknown>) => (done = p) });
      await done;
      expect(added.map((r) => r.url)).toEqual(['./', 'assets/a.js', 'index.html']);
      expect(added.every((r) => r.cache === 'reload')).toBe(true);
      const get = async (path: string) => {
        let answer: Promise<unknown> = Promise.resolve();
        on.fetch({ request: { method: 'GET', mode: 'cors', url: `https://x.test/${path}` }, respondWith: (p: Promise<unknown>) => (answer = p) });
        return answer;
      };
      expect(await get('assets/a.js')).toBe('mine');
      expect(await get('elsewhere.js')).toBe('network');
      expect(new Set(opened)).toEqual(new Set([`stratagem-${read(sw).version}`]));
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  describe('opening a page', () => {
    // the worker with a network that behaves as each test says
    function opener(fetch: () => Promise<unknown>) {
      const dir = site({ 'index.html': 'page', 'guide.html': 'guide' });
      try {
        const kept: Record<string, string> = { '/': 'kept game', '/guide.html': 'kept guide' };
        const cache = { match: async (req: any) => kept[typeof req === 'string' ? '/' : new URL(req.url).pathname] };
        const on: Record<string, (e: any) => void> = {};
        const self = { addEventListener: (type: string, fn: (e: any) => void) => (on[type] = fn) };
        new Function('self', 'caches', 'location', 'fetch', serviceWorker(dir, listFiles(dir)))(self, { open: async () => cache }, { origin: 'https://x.test' }, fetch);
        return (path: string) => {
          let answer: Promise<unknown> = Promise.resolve();
          on.fetch({ request: { method: 'GET', mode: 'navigate', url: `https://x.test${path}` }, respondWith: (p: Promise<unknown>) => (answer = p) });
          return answer;
        };
      } finally {
        rmSync(dir, { recursive: true });
      }
    }
    afterEach(() => vi.useRealTimers());

    it('takes the network\'s answer when it is good, or a redirect to follow', async () => {
      for (const answer of [{ status: 200 }, { status: 0, type: 'opaqueredirect' }]) {
        expect(await opener(async () => answer)('/')).toBe(answer);
      }
    });

    it('opens the kept copy offline, and the game for a page it has not kept', async () => {
      const open = opener(async () => {
        throw new TypeError('Failed to fetch');
      });
      expect(await open('/guide.html')).toBe('kept guide');
      expect(await open('/elsewhere')).toBe('kept game');
    });

    it('opens the kept copy when the host fails, but passes on the error for other pages', async () => {
      for (const status of [404, 500, 503]) {
        const error = { status };
        const open = opener(async () => error);
        expect(await open('/')).toBe('kept game');
        expect(await open('/elsewhere')).toBe(error);
      }
    });

    it('does not wait for ever on a network that never answers', async () => {
      vi.useFakeTimers();
      let opened: unknown;
      void opener(() => new Promise(() => {}))('/').then((x) => (opened = x));
      await vi.advanceTimersByTimeAsync(3900);
      expect(opened).toBeUndefined();
      await vi.advanceTimersByTimeAsync(200);
      expect(opened).toBe('kept game');
    });

    it('waits as long as it takes for a page it has not kept', async () => {
      vi.useFakeTimers();
      const page = { status: 200 };
      let opened: unknown;
      void opener(() => new Promise((resolve) => setTimeout(() => resolve(page), 9000)))('/elsewhere').then((x) => (opened = x));
      await vi.advanceTimersByTimeAsync(8000);
      expect(opened).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1500);
      expect(opened).toBe(page);
    });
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
