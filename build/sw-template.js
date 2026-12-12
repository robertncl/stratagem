// The service worker: it keeps the game on the device, so it starts offline
// and installs to a phone's home screen. build/pwa.ts writes it into dist/,
// filling in every file of the build and a version that changes with them.
const VERSION = __VERSION__;
const FILES = __FILES__;
const CACHE = `stratagem-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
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
    e.respondWith(fetch(req).catch(() => caches.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit ?? caches.match('./'))));
    return;
  }
  // everything else is named by its content, so the kept copy is never stale. Ignore Vary:
  // servers often send "Vary: Origin", and module scripts are fetched with an Origin header
  // that the copies, fetched at install, were not
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit ?? fetch(req)));
});
