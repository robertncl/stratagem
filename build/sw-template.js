// The service worker: it keeps the game on the device, so it starts offline
// and installs to a phone's home screen. build/pwa.ts writes it into dist/,
// filling in every file of the build and a version that changes with them.
const VERSION = __VERSION__;
const FILES = __FILES__;
const CACHE = `stratagem-${VERSION}`;

// Look only in this version's cache: a bare caches.match() searches every cache of
// the origin, which other sites on the same host (github.io, say) may share.
const kept = (req, opts) => caches.open(CACHE).then((cache) => cache.match(req, opts));

// Fetched past the browser's own HTTP cache, which could still hold the last version's pages.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

// A new version waits until no page of the old one is open, so a game in
// progress never loses a file it may still load (the 3D models come later).
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('stratagem-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // pages: the network first, so a new version arrives when online; the kept copy offline
    e.respondWith(fetch(req).catch(() => kept(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? kept('./'))));
    return;
  }
  // everything else is named by its content, so the kept copy is never stale. Ignore Vary:
  // servers often send "Vary: Origin", and module scripts are fetched with an Origin header
  // that the copies, fetched at install, were not
  e.respondWith(kept(req, { ignoreVary: true }).then((hit) => hit ?? fetch(req)));
});
