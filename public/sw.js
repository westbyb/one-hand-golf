// Offline cache. The build id and file list below are filled in at build time (tools/sw-plugin.mjs), so every
// deploy gets a new cache name; old caches are deleted on activate.
const CACHE = 'ohg-__BUILD__';
const FILES = __PRECACHE__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ohg-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Pages and the worker itself: network first so a new deploy shows up, cache when offline.
  const fresh = req.mode === 'navigate' || req.url.endsWith('/sw.js');
  e.respondWith(
    fresh
      ? fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return r; })
          .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
      : caches.match(req).then((r) => r || fetch(req).then((n) => { const c = n.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return n; })),
  );
});
