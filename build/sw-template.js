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

// How long a page may wait for the network when there is a copy on the device.
const PATIENCE_MS = 4000;

// Pages: the network first, so a new version arrives when online. The kept copy when the
// network is gone, when it is too slow to answer (a weak signal can hang for a minute on a
// blank screen), and when the host answers with an error for a page the game has.
async function page(req) {
  const network = fetch(req).catch(() => undefined);
  const answer = await Promise.race([network, new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))]);
  // a redirect has status 0 here, and is the browser's to follow
  if (answer && answer.status < 400) return answer;
  return (await kept(req, { ignoreSearch: true, ignoreVary: true })) ?? (await network) ?? kept('./');
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(page(req));
    return;
  }
  // everything else is named by its content, so the kept copy is never stale. Ignore Vary:
  // servers often send "Vary: Origin", and module scripts are fetched with an Origin header
  // that the copies, fetched at install, were not
  e.respondWith(kept(req, { ignoreVary: true }).then((hit) => hit ?? fetch(req)));
});
